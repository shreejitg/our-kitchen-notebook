export const REGION_DELIMITER = ' > ';

export const INDIA_SUBREGIONS: Record<string, string[]> = {
  'South Indian': [
    'Tamil Nadu',
    'Kerala',
    'Karnataka',
    'Andhra & Telangana',
    'Chettinad',
    'Udupi',
    'Malabar',
  ],
  'North Indian': [
    'Punjabi',
    'Rajasthani',
    'Mughlai',
    'Kashmiri',
    'Awadhi',
    'Delhi',
  ],
  'West Indian': ['Gujarati', 'Maharashtrian', 'Goan'],
  'East Indian': ['Bengali', 'Odia', 'Assamese'],
  'Indo-Chinese': [],
};

export const OTHER_COUNTRIES = [
  'Thailand',
  'Italy',
  'Mexico',
  'China',
  'Japan',
  'Korea',
  'Vietnam',
  'Greece',
  'Lebanon',
  'Middle Eastern',
  'Mediterranean',
  'United States',
  'France',
  'Spain',
  'Ethiopia',
];

export const REGION_PROMPT_GUIDANCE = `Use the canonical region hierarchy:
- For Indian recipes, be granular: "India" (general), "India > South Indian", "India > South Indian > Tamil Nadu", "India > South Indian > Kerala", "India > South Indian > Karnataka", "India > South Indian > Andhra & Telangana", "India > South Indian > Chettinad", "India > South Indian > Udupi", "India > South Indian > Malabar", "India > North Indian", "India > North Indian > Punjabi", "India > West Indian > Gujarati", "India > East Indian > Bengali", "India > Indo-Chinese", etc.
- For all other countries, use Country-level only (no sub-regions): e.g., "Thailand", "Italy", "Mexico", "China", "Japan", "Korea", "Vietnam", "Greece", "Lebanon", "United States", "France", "Spain", "Ethiopia".`;

export interface ParsedRegion {
  country: string;
  subregion?: string;
  state?: string;
  path: string[];
  canonical: string;
}

export interface RegionFilterTree {
  countries: string[];
  indiaSubregions: string[];
  indiaStatesBySubregion: Record<string, string[]>;
}

const INDIA_STATE_RULES: Array<{ pattern: RegExp; subregion: string; state: string }> = [
  { pattern: /\b(tamil\s*nadu|tamil|madras)\b/i, subregion: 'South Indian', state: 'Tamil Nadu' },
  { pattern: /\b(chettinad|karaikudi)\b/i, subregion: 'South Indian', state: 'Chettinad' },
  { pattern: /\bmalabar\b/i, subregion: 'South Indian', state: 'Malabar' },
  { pattern: /\b(kerala|malayali|travancore|cochin|kochi)\b/i, subregion: 'South Indian', state: 'Kerala' },
  { pattern: /\budupi\b/i, subregion: 'South Indian', state: 'Udupi' },
  { pattern: /\b(karnataka|mysore|mangalore|mangalorean|bangalore|kannada)\b/i, subregion: 'South Indian', state: 'Karnataka' },
  { pattern: /\b(andhra|telangana|hyderabadi|hyderabad|rayalaseema)\b/i, subregion: 'South Indian', state: 'Andhra & Telangana' },
  { pattern: /\b(punjabi|punjab|amritsari)\b/i, subregion: 'North Indian', state: 'Punjabi' },
  { pattern: /\b(rajasthani|rajasthan|jaipur|marwari)\b/i, subregion: 'North Indian', state: 'Rajasthani' },
  { pattern: /\bmughlai\b/i, subregion: 'North Indian', state: 'Mughlai' },
  { pattern: /\b(kashmiri|kashmir)\b/i, subregion: 'North Indian', state: 'Kashmiri' },
  { pattern: /\b(awadhi|lucknowi|lucknow)\b/i, subregion: 'North Indian', state: 'Awadhi' },
  { pattern: /\bdelhi\b/i, subregion: 'North Indian', state: 'Delhi' },
  { pattern: /\b(gujarati|gujarat|kathiyawadi)\b/i, subregion: 'West Indian', state: 'Gujarati' },
  { pattern: /\b(maharashtrian|maharashtra|marathi|konkani|mumbai|malvani)\b/i, subregion: 'West Indian', state: 'Maharashtrian' },
  { pattern: /\b(goan|goa)\b/i, subregion: 'West Indian', state: 'Goan' },
  { pattern: /\b(bengali|bengal|kolkata)\b/i, subregion: 'East Indian', state: 'Bengali' },
  { pattern: /\b(odia|oriya|odisha)\b/i, subregion: 'East Indian', state: 'Odia' },
  { pattern: /\b(assamese|assam)\b/i, subregion: 'East Indian', state: 'Assamese' },
];

const INDIA_SUBREGION_RULES: Array<{ pattern: RegExp; subregion: string }> = [
  { pattern: /\bindo[\s-]*chinese\b/i, subregion: 'Indo-Chinese' },
  { pattern: /\bsouth\s+india(?:n)?\b/i, subregion: 'South Indian' },
  { pattern: /\bnorth\s+india(?:n)?\b/i, subregion: 'North Indian' },
  { pattern: /\bwest(?:ern)?\s+india(?:n)?\b/i, subregion: 'West Indian' },
  { pattern: /\beast(?:ern)?\s+india(?:n)?\b/i, subregion: 'East Indian' },
];

const COUNTRY_RULES: Array<{ pattern: RegExp; country: string; aliases: string[] }> = [
  { pattern: /\b(thai|thailand)\b/i, country: 'Thailand', aliases: ['thai', 'thailand'] },
  { pattern: /\b(italian|italy|tuscan|sicilian|neapolitan|roman)\b/i, country: 'Italy', aliases: ['italian', 'italy'] },
  { pattern: /\b(mexican|mexico|tex[\s-]*mex|oaxacan|yucatan)\b/i, country: 'Mexico', aliases: ['mexican', 'mexico'] },
  { pattern: /\b(chinese|china|sichuan|szechuan|cantonese|hunan)\b/i, country: 'China', aliases: ['chinese', 'china'] },
  { pattern: /\b(japanese|japan|osaka|kyoto|tokyo)\b/i, country: 'Japan', aliases: ['japanese', 'japan'] },
  { pattern: /\b(korean|korea|seoul)\b/i, country: 'Korea', aliases: ['korean', 'korea'] },
  { pattern: /\b(vietnamese|vietnam)\b/i, country: 'Vietnam', aliases: ['vietnamese', 'vietnam'] },
  { pattern: /\b(greek|greece)\b/i, country: 'Greece', aliases: ['greek', 'greece'] },
  { pattern: /\b(lebanese|lebanon)\b/i, country: 'Lebanon', aliases: ['lebanese', 'lebanon'] },
  { pattern: /\b(middle\s*eastern|levantine)\b/i, country: 'Middle Eastern', aliases: ['middle eastern'] },
  { pattern: /\bmediterranean\b/i, country: 'Mediterranean', aliases: ['mediterranean'] },
  { pattern: /\b(american|united\s*states|usa|u\.s\.)\b/i, country: 'United States', aliases: ['american', 'united states', 'usa'] },
  { pattern: /\b(french|france|provencal)\b/i, country: 'France', aliases: ['french', 'france'] },
  { pattern: /\b(spanish|spain|catalan|basque)\b/i, country: 'Spain', aliases: ['spanish', 'spain'] },
  { pattern: /\b(ethiopian|ethiopia)\b/i, country: 'Ethiopia', aliases: ['ethiopian', 'ethiopia'] },
];

function titleCaseClean(value: string): string {
  return value
    .trim()
    .replace(/\s+/g, ' ')
    .split(' ')
    .map((word) =>
      word.length === 0 ? '' : word[0].toUpperCase() + word.slice(1).toLowerCase()
    )
    .join(' ');
}

export function buildRegionPath(
  country: string,
  subregion?: string,
  state?: string
): string {
  const cleanCountry = country.trim();
  if (!cleanCountry) return '';
  if (cleanCountry.toLowerCase() !== 'india') {
    return cleanCountry;
  }

  const parts = ['India'];
  const cleanSub = subregion?.trim();
  const cleanState = state?.trim();

  if (cleanSub) {
    parts.push(cleanSub);
    if (cleanState) {
      parts.push(cleanState);
    }
  }

  return parts.join(REGION_DELIMITER);
}

/**
 * Parses canonical `>` paths AND legacy freeform region strings into the
 * normalized hierarchy (granular 3-level for India; Country-level for others).
 */
export function parseRegionHierarchy(raw: string | null | undefined): ParsedRegion {
  const input = (raw || '').trim();
  if (!input) {
    return { country: '', path: [], canonical: '' };
  }

  // Handle canonical `>` paths explicitly
  if (input.includes('>')) {
    const segments = input
      .split('>')
      .map((s) => s.trim())
      .filter(Boolean);
    if (segments.length > 0 && /^india(n)?$/i.test(segments[0])) {
      const subRaw = segments[1] || '';
      const stateRaw = segments[2] || '';

      // Match canonical subregion key if possible
      const matchedSubKey =
        Object.keys(INDIA_SUBREGIONS).find(
          (k) => k.toLowerCase() === subRaw.toLowerCase()
        ) ||
        INDIA_SUBREGION_RULES.find((r) => r.pattern.test(subRaw))?.subregion ||
        (subRaw ? titleCaseClean(subRaw) : '');

      if (!matchedSubKey) {
        return { country: 'India', path: ['India'], canonical: 'India' };
      }

      if (stateRaw) {
        const matchedState =
          INDIA_STATE_RULES.find((r) => r.pattern.test(stateRaw))?.state ||
          titleCaseClean(stateRaw);
        const path = ['India', matchedSubKey, matchedState];
        return {
          country: 'India',
          subregion: matchedSubKey,
          state: matchedState,
          path,
          canonical: path.join(REGION_DELIMITER),
        };
      }

      const path = ['India', matchedSubKey];
      return {
        country: 'India',
        subregion: matchedSubKey,
        path,
        canonical: path.join(REGION_DELIMITER),
      };
    }

    // Non-India canonical path: collapse to country-level only
    if (segments.length > 0) {
      const countryOnly = parseRegionHierarchy(segments[0]).country || titleCaseClean(segments[0]);
      return { country: countryOnly, path: [countryOnly], canonical: countryOnly };
    }
  }

  // 1. Check Indian states/styles first (most granular)
  for (const rule of INDIA_STATE_RULES) {
    if (rule.pattern.test(input)) {
      const path = ['India', rule.subregion, rule.state];
      return {
        country: 'India',
        subregion: rule.subregion,
        state: rule.state,
        path,
        canonical: path.join(REGION_DELIMITER),
      };
    }
  }

  // 2. Check Indian subregions
  for (const rule of INDIA_SUBREGION_RULES) {
    if (rule.pattern.test(input)) {
      const path = ['India', rule.subregion];
      return {
        country: 'India',
        subregion: rule.subregion,
        path,
        canonical: path.join(REGION_DELIMITER),
      };
    }
  }

  // 3. Check general India / Indian
  if (/\b(india|indian)\b/i.test(input)) {
    return { country: 'India', path: ['India'], canonical: 'India' };
  }

  // 4. Check known non-Indian countries (collapse to country level)
  for (const rule of COUNTRY_RULES) {
    if (rule.pattern.test(input)) {
      return {
        country: rule.country,
        path: [rule.country],
        canonical: rule.country,
      };
    }
  }

  // 5. Fallback for unrecognized non-Indian strings: take top-level label cleanly
  const topSegment = input.split(/[>,/(]/)[0]?.trim() || input;
  const country = titleCaseClean(topSegment);
  return { country, path: [country], canonical: country };
}

export function normalizeRegionTag(raw: string | null | undefined): string {
  return parseRegionHierarchy(raw).canonical;
}

export function formatRegionDisplay(raw: string | null | undefined): string {
  const parsed = parseRegionHierarchy(raw);
  return parsed.path.join(' · ');
}

/**
 * Hierarchical prefix filter:
 *  - `'India'` matches `'India'`, `'India > South Indian'`, `'India > South Indian > Kerala'`.
 *  - `'India > South Indian'` matches `'India > South Indian'` and `'India > South Indian > Tamil Nadu'`,
 *    but NOT plain `'India'` or `'India > North Indian'`.
 *  - `'Thailand'` matches `'Thailand'`.
 */
export function matchesRegionFilter(
  recipeRegion: string | null | undefined,
  filterRegion: string | null | undefined
): boolean {
  if (!filterRegion || filterRegion === 'All') return true;

  const target = parseRegionHierarchy(filterRegion);
  if (target.path.length === 0) return true;

  const actual = parseRegionHierarchy(recipeRegion);
  if (actual.path.length < target.path.length) return false;

  return target.path.every(
    (seg, idx) => actual.path[idx]?.toLowerCase() === seg.toLowerCase()
  );
}

/**
 * Returns searchable lowercase tokens for a region including common adjectival
 * aliases (`"indian"` for `India`, `"thai"` for `Thailand`, etc.).
 */
export function getRegionSearchTokens(raw: string | null | undefined): string[] {
  const parsed = parseRegionHierarchy(raw);
  if (!parsed.country) return [];

  const tokens = new Set<string>();
  for (const seg of parsed.path) {
    tokens.add(seg.toLowerCase());
  }

  if (parsed.country === 'India') {
    tokens.add('india');
    tokens.add('indian');
  } else {
    const rule = COUNTRY_RULES.find((r) => r.country === parsed.country);
    if (rule) {
      for (const alias of rule.aliases) {
        tokens.add(alias);
      }
    }
  }

  return Array.from(tokens);
}

export function buildRegionFilterTree(
  regions: Array<string | null | undefined>
): RegionFilterTree {
  const countrySet = new Set<string>();
  const subregionSet = new Set<string>();
  const stateMap = new Map<string, Set<string>>();

  for (const raw of regions) {
    const parsed = parseRegionHierarchy(raw);
    if (!parsed.country) continue;
    countrySet.add(parsed.country);

    if (parsed.country === 'India' && parsed.subregion) {
      subregionSet.add(parsed.subregion);
      if (parsed.state) {
        if (!stateMap.has(parsed.subregion)) {
          stateMap.set(parsed.subregion, new Set());
        }
        stateMap.get(parsed.subregion)!.add(parsed.state);
      }
    }
  }

  const countries = Array.from(countrySet).sort((a, b) => {
    if (a === 'India') return -1;
    if (b === 'India') return 1;
    return a.localeCompare(b);
  });

  const knownSubOrder = Object.keys(INDIA_SUBREGIONS);
  const indiaSubregions = Array.from(subregionSet).sort((a, b) => {
    const ia = knownSubOrder.indexOf(a);
    const ib = knownSubOrder.indexOf(b);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.localeCompare(b);
  });

  const indiaStatesBySubregion: Record<string, string[]> = {};
  for (const [sub, states] of stateMap.entries()) {
    indiaStatesBySubregion[sub] = Array.from(states).sort((a, b) => a.localeCompare(b));
  }

  return { countries, indiaSubregions, indiaStatesBySubregion };
}
