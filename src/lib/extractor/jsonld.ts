export interface InstructionSection {
  name: string | null;
  steps: string[];
}

export interface ExtractedJsonLdRecipe {
  name?: string;
  servings: number | null;
  prepTime: string;
  cookTime: string;
  ingredients: string[];
  instructions: string[];
  instructionSections: InstructionSection[];
  ratingValue: number | null;
  ratingCount: number | null;
  author?: string;
}

/**
 * Formats ISO-8601 duration strings like "PT15M", "PT1H30M", "PT1H" into "15 min", "1 hr 30 min".
 */
export function formatIsoDuration(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';

  const match = trimmed.match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/i);
  if (!match) return trimmed;

  const days = match[1] ? Number(match[1]) : 0;
  const hours = match[2] ? Number(match[2]) : 0;
  const mins = match[3] ? Number(match[3]) : 0;

  const parts: string[] = [];
  if (days > 0) parts.push(`${days} d`);
  if (hours > 0) parts.push(`${hours} hr`);
  if (mins > 0) parts.push(`${mins} min`);

  return parts.join(' ');
}

export function parseServingsFromYield(raw: unknown): number | null {
  const text = Array.isArray(raw) ? String(raw[0] ?? '') : String(raw ?? '');
  const match = text.match(/(\d+)/);
  if (!match) return null;
  const n = Number(match[1]);
  return Number.isInteger(n) && n > 0 && n <= 100 ? n : null;
}

function parseAggregateRating(raw: unknown): {
  ratingValue: number | null;
  ratingCount: number | null;
} {
  if (!raw || typeof raw !== 'object') {
    return { ratingValue: null, ratingCount: null };
  }
  const obj = raw as Record<string, unknown>;
  const rawVal = Number(obj.ratingValue);
  const ratingValue =
    Number.isFinite(rawVal) && rawVal > 0 && rawVal <= 5
      ? Math.round(rawVal * 100) / 100
      : null;

  const rawRatingCount = Number(obj.ratingCount);
  const rawReviewCount = Number(obj.reviewCount);
  let ratingCount: number | null = null;
  if (Number.isInteger(rawRatingCount) && rawRatingCount > 0) {
    ratingCount = rawRatingCount;
  } else if (Number.isFinite(rawRatingCount) && rawRatingCount >= 1) {
    ratingCount = Math.round(rawRatingCount);
  } else if (Number.isInteger(rawReviewCount) && rawReviewCount > 0) {
    ratingCount = rawReviewCount;
  } else if (Number.isFinite(rawReviewCount) && rawReviewCount >= 1) {
    ratingCount = Math.round(rawReviewCount);
  }

  return { ratingValue, ratingCount };
}

function parseAuthorName(raw: unknown): string | undefined {
  if (typeof raw === 'string') {
    const cleaned = decodeBasicEntities(raw);
    return cleaned || undefined;
  }
  if (Array.isArray(raw)) {
    for (const entry of raw) {
      const parsed = parseAuthorName(entry);
      if (parsed) return parsed;
    }
    return undefined;
  }
  if (raw && typeof raw === 'object') {
    const name = (raw as Record<string, unknown>).name;
    if (typeof name === 'string') {
      const cleaned = decodeBasicEntities(name);
      return cleaned || undefined;
    }
  }
  return undefined;
}

function decodeBasicEntities(text: string): string {
  return text
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x27;/gi, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_, num) => String.fromCharCode(Number(num)))
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isRecipeNode(node: unknown): node is Record<string, unknown> {
  if (!node || typeof node !== 'object') return false;
  const typeVal = (node as Record<string, unknown>)['@type'];
  if (typeof typeVal === 'string') {
    return typeVal.toLowerCase() === 'recipe';
  }
  if (Array.isArray(typeVal)) {
    return typeVal.some((t) => typeof t === 'string' && t.toLowerCase() === 'recipe');
  }
  return false;
}

function findRecipeObject(parsed: unknown): Record<string, unknown> | null {
  if (!parsed) return null;

  if (Array.isArray(parsed)) {
    for (const item of parsed) {
      const found = findRecipeObject(item);
      if (found) return found;
    }
    return null;
  }

  if (typeof parsed === 'object') {
    if (isRecipeNode(parsed)) return parsed;
    const obj = parsed as Record<string, unknown>;
    if (Array.isArray(obj['@graph'])) {
      return findRecipeObject(obj['@graph']);
    }
  }

  return null;
}

function flattenInstructions(raw: unknown): string[] {
  if (!raw) return [];

  if (typeof raw === 'string') {
    return raw
      .split(/\r?\n+/)
      .map(decodeBasicEntities)
      .filter(Boolean);
  }

  if (Array.isArray(raw)) {
    const out: string[] = [];
    for (const entry of raw) {
      if (typeof entry === 'string') {
        const cleaned = decodeBasicEntities(entry);
        if (cleaned) out.push(cleaned);
      } else if (entry && typeof entry === 'object') {
        const obj = entry as Record<string, unknown>;
        if (typeof obj.text === 'string') {
          const cleaned = decodeBasicEntities(obj.text);
          if (cleaned) out.push(cleaned);
        } else if (Array.isArray(obj.itemListElement)) {
          out.push(...flattenInstructions(obj.itemListElement));
        } else if (typeof obj.name === 'string') {
          const cleaned = decodeBasicEntities(obj.name);
          if (cleaned) out.push(cleaned);
        }
      }
    }
    return out;
  }

  return [];
}

/**
 * Preserves HowToSection headers (e.g. "Instant Pot Method" vs "Stovetop Method")
 * so the LLM can deterministically select ONLY the Instant Pot instructions.
 */
function extractInstructionSections(raw: unknown): InstructionSection[] {
  if (!raw) return [];

  if (typeof raw === 'string') {
    const steps = flattenInstructions(raw);
    return steps.length > 0 ? [{ name: null, steps }] : [];
  }

  if (!Array.isArray(raw)) return [];

  const sections: InstructionSection[] = [];
  let looseSteps: string[] = [];

  const flushLoose = () => {
    if (looseSteps.length > 0) {
      sections.push({ name: null, steps: looseSteps });
      looseSteps = [];
    }
  };

  for (const entry of raw) {
    if (typeof entry === 'string') {
      const cleaned = decodeBasicEntities(entry);
      if (cleaned) looseSteps.push(cleaned);
    } else if (entry && typeof entry === 'object') {
      const obj = entry as Record<string, unknown>;
      if (Array.isArray(obj.itemListElement)) {
        flushLoose();
        const sectionName =
          typeof obj.name === 'string' ? decodeBasicEntities(obj.name) || null : null;
        const steps = flattenInstructions(obj.itemListElement);
        if (steps.length > 0) {
          sections.push({ name: sectionName, steps });
        }
      } else if (typeof obj.text === 'string') {
        const cleaned = decodeBasicEntities(obj.text);
        if (cleaned) looseSteps.push(cleaned);
      } else if (typeof obj.name === 'string') {
        const cleaned = decodeBasicEntities(obj.name);
        if (cleaned) looseSteps.push(cleaned);
      }
    }
  }

  flushLoose();
  return sections;
}

export function formatInstructionsForPrompt(extracted: ExtractedJsonLdRecipe): string {
  const hasNamedSection = extracted.instructionSections.some((s) => Boolean(s.name));
  if (!hasNamedSection) {
    return extracted.instructions.map((s, idx) => `  ${idx + 1}. ${s}`).join('\n');
  }

  const lines: string[] = [];
  for (const section of extracted.instructionSections) {
    if (section.name) {
      lines.push(`  [Section: ${section.name}]`);
    } else {
      lines.push(`  [Section: General]`);
    }
    section.steps.forEach((step, idx) => {
      lines.push(`    ${idx + 1}. ${step}`);
    });
  }
  return lines.join('\n');
}

/**
 * Extracts schema.org/Recipe JSON-LD metadata from a recipe blog's HTML.
 */
export function extractJsonLdRecipeFromHtml(html: string): ExtractedJsonLdRecipe | null {
  const scriptRegex = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;

  while ((match = scriptRegex.exec(html)) !== null) {
    const jsonText = match[1].trim();
    if (!jsonText) continue;

    try {
      const parsed = JSON.parse(jsonText);
      const recipe = findRecipeObject(parsed);
      if (!recipe) continue;

      const ingredients = Array.isArray(recipe.recipeIngredient)
        ? recipe.recipeIngredient
            .filter((item): item is string => typeof item === 'string')
            .map(decodeBasicEntities)
            .filter(Boolean)
        : [];

      const instructionSections = extractInstructionSections(recipe.recipeInstructions);
      const instructions = instructionSections.flatMap((s) => s.steps);
      const { ratingValue, ratingCount } = parseAggregateRating(recipe.aggregateRating);
      const author = parseAuthorName(recipe.author);

      return {
        name: typeof recipe.name === 'string' ? decodeBasicEntities(recipe.name) : undefined,
        servings: parseServingsFromYield(recipe.recipeYield),
        prepTime: formatIsoDuration(recipe.prepTime),
        cookTime: formatIsoDuration(recipe.cookTime),
        ingredients,
        instructions,
        instructionSections,
        ratingValue,
        ratingCount,
        ...(author ? { author } : {}),
      };
    } catch {
      // Ignore malformed JSON-LD blocks and continue scanning
    }
  }

  return null;
}

export function stripHtmlToReadableText(html: string, maxChars = 18000): string {
  const cleaned = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();

  return cleaned.slice(0, maxChars);
}

export async function fetchPageWithFinalUrl(
  url: string,
  timeoutMs = 10000
): Promise<{ html: string; finalUrl: string } | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
        Accept: 'text/html,application/xhtml+xml',
      },
      redirect: 'follow',
    });

    if (!response.ok) return null;
    const contentType = (response.headers.get('content-type') || '').toLowerCase();
    if (
      contentType &&
      !contentType.includes('text/html') &&
      !contentType.includes('application/xhtml+xml') &&
      !contentType.includes('xml')
    ) {
      return null;
    }

    const html = await response.text();
    return { html, finalUrl: response.url || url };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchPageHtml(url: string, timeoutMs = 10000): Promise<string | null> {
  const result = await fetchPageWithFinalUrl(url, timeoutMs);
  return result?.html ?? null;
}
