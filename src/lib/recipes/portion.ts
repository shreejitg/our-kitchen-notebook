const NICE_FRACTIONS: Array<{ value: number; glyph: string }> = [
  { value: 0, glyph: '' },
  { value: 0.125, glyph: '⅛' },
  { value: 0.25, glyph: '¼' },
  { value: 1 / 3, glyph: '⅓' },
  { value: 0.5, glyph: '½' },
  { value: 2 / 3, glyph: '⅔' },
  { value: 0.75, glyph: '¾' },
  { value: 0.875, glyph: '⅞' },
  { value: 1, glyph: '' },
];

export function scaleQuantity(
  qty: number | null | undefined,
  baseServings: number,
  targetServings: number
): number | null {
  if (qty === null || qty === undefined || !Number.isFinite(qty)) {
    return null;
  }
  const safeBase = baseServings > 0 ? baseServings : 1;
  const safeTarget = targetServings > 0 ? targetServings : 1;
  return (qty * safeTarget) / safeBase;
}

export function formatQuantity(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return '';
  }
  if (value <= 0) return '0';

  const whole = Math.floor(value);
  const remainder = value - whole;

  let closest = NICE_FRACTIONS[0];
  let minDiff = Math.abs(remainder - closest.value);

  for (const candidate of NICE_FRACTIONS) {
    const diff = Math.abs(remainder - candidate.value);
    if (diff < minDiff) {
      minDiff = diff;
      closest = candidate;
    }
  }

  if (minDiff <= 0.045) {
    if (closest.value === 0) {
      return String(whole);
    }
    if (closest.value === 1) {
      return String(whole + 1);
    }
    return whole > 0 ? `${whole} ${closest.glyph}` : closest.glyph;
  }

  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toString();
}

export function formatScaleFactor(baseServings: number, targetServings: number): string {
  const safeBase = baseServings > 0 ? baseServings : 1;
  const factor = targetServings / safeBase;
  if (Math.abs(factor - 1) < 0.001) return '1× (Base)';
  const rounded = Math.round(factor * 100) / 100;
  return `${rounded}×`;
}

export function parseNumericQuantity(raw: string): number | null {
  const cleaned = raw.trim();
  if (!cleaned) return null;

  const unicodeMap: Record<string, number> = {
    '⅛': 0.125,
    '¼': 0.25,
    '⅓': 1 / 3,
    '½': 0.5,
    '⅔': 2 / 3,
    '¾': 0.75,
    '⅞': 0.875,
  };

  // Pure unicode fraction like "½" or mixed like "1 ½"
  const unicodeMatch = cleaned.match(/^(\d+)?\s*([⅛¼⅓½⅔¾⅞])$/);
  if (unicodeMatch) {
    const whole = unicodeMatch[1] ? Number(unicodeMatch[1]) : 0;
    const frac = unicodeMap[unicodeMatch[2]] ?? 0;
    return whole + frac;
  }

  // Mixed fraction like "1 1/2"
  const mixedMatch = cleaned.match(/^(\d+)\s+(\d+)\s*\/\s*(\d+)$/);
  if (mixedMatch) {
    const whole = Number(mixedMatch[1]);
    const num = Number(mixedMatch[2]);
    const den = Number(mixedMatch[3]);
    if (den > 0) return whole + num / den;
  }

  // Simple fraction like "3/4"
  const fracMatch = cleaned.match(/^(\d+)\s*\/\s*(\d+)$/);
  if (fracMatch) {
    const num = Number(fracMatch[1]);
    const den = Number(fracMatch[2]);
    if (den > 0) return num / den;
  }

  // Decimal or integer like "2.5"
  const numMatch = cleaned.match(/^\d+(?:\.\d+)?$/);
  if (numMatch) {
    return Number(cleaned);
  }

  return null;
}

export type StepSegment =
  | { type: 'text'; value: string }
  | { type: 'quantity'; value: string };

const STEP_TOKEN_REGEX = /\{\{\s*([^}|]+?)\s*(?:\|\s*([^}]*?)\s*)?\}\}/g;

/**
 * Parses inline `{{qty|unit}}` tokens inside a preparation step and scales
 * each quantity dynamically to match the user's selected servings.
 */
export function parseScaledStepSegments(
  text: string,
  baseServings: number,
  targetServings: number
): StepSegment[] {
  const segments: StepSegment[] = [];
  let lastIndex = 0;
  STEP_TOKEN_REGEX.lastIndex = 0;

  let match: RegExpExecArray | null;
  while ((match = STEP_TOKEN_REGEX.exec(text)) !== null) {
    if (match.index > lastIndex) {
      segments.push({
        type: 'text',
        value: text.slice(lastIndex, match.index),
      });
    }

    const rawQty = (match[1] || '').trim();
    const rawUnit = (match[2] || '').trim();
    const numericQty = parseNumericQuantity(rawQty);

    let formattedQty = rawQty;
    if (numericQty !== null) {
      const scaled = scaleQuantity(numericQty, baseServings, targetServings);
      formattedQty = formatQuantity(scaled);
    }

    const display = [formattedQty, rawUnit].filter(Boolean).join(' ');
    segments.push({
      type: 'quantity',
      value: display,
    });

    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < text.length) {
    segments.push({
      type: 'text',
      value: text.slice(lastIndex),
    });
  }

  if (segments.length === 0) {
    return [{ type: 'text', value: text }];
  }

  return segments;
}

/**
 * Converts `{{1|cup}}` tokens into plain text (`1 cup`) for emails/search/logs.
 */
export function stripStepTokens(
  text: string,
  baseServings = 4,
  targetServings = 4
): string {
  return parseScaledStepSegments(text, baseServings, targetServings)
    .map((s) => s.value)
    .join('');
}
