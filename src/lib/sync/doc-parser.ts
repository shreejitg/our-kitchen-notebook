import type { SourceType } from '@/types/recipe';

export interface ParsedDocRecipeRow {
  title: string;
  sourceUrl: string | null;
  sourceLabel: string | null;
  sourceType: SourceType;
  flavorProfile: string;
  region: string;
  whyToTry: string;
  scheduleRaw: string;
  triedRaw: string;
  tried: boolean;
  notes: string;
}

export interface ParsedAutomationDoc {
  rows: ParsedDocRecipeRow[];
  triedRows: ParsedDocRecipeRow[];
  tips: string[];
}

/**
 * Splits a Markdown table row into cell strings while respecting escaped pipes (`\|`).
 */
function splitMarkdownRow(line: string): string[] {
  let trimmed = line.trim();
  if (trimmed.startsWith('|')) trimmed = trimmed.slice(1);
  if (trimmed.endsWith('|') && !trimmed.endsWith('\\|')) trimmed = trimmed.slice(0, -1);

  const cells: string[] = [];
  let current = '';
  for (let i = 0; i < trimmed.length; i += 1) {
    const ch = trimmed[i];
    if (ch === '\\' && trimmed[i + 1] === '|') {
      current += '|';
      i += 1;
    } else if (ch === '|') {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function isSeparatorRow(line: string): boolean {
  const cells = splitMarkdownRow(line);
  return cells.length > 0 && cells.every((c) => /^:?-{2,}:?$/.test(c.trim()) || c.trim() === '');
}

function stripMarkdownFormatting(text: string): string {
  return text
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/__(.*?)__/g, '$1')
    .replace(/\*(.*?)\*/g, '$1')
    .replace(/\\([~*_`[\]()#+-])/g, '$1')
    .trim();
}

export function extractLinkInfo(cell: string): {
  url: string | null;
  label: string | null;
} {
  const mdLink = cell.match(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/i);
  if (mdLink) {
    return {
      label: stripMarkdownFormatting(mdLink[1]),
      url: mdLink[2].trim(),
    };
  }

  const bareUrl = cell.match(/https?:\/\/[^\s<>)]+/i);
  if (bareUrl) {
    return {
      label: null,
      url: bareUrl[0].trim(),
    };
  }

  return { label: null, url: null };
}

export function detectSourceType(url: string | null, label: string | null): SourceType {
  if (!url && !label) return 'manual';
  const loweredUrl = (url || '').toLowerCase();
  const loweredLabel = (label || '').toLowerCase();

  if (
    loweredUrl.includes('youtube.com/') ||
    loweredUrl.includes('youtu.be/') ||
    loweredUrl.includes('vimeo.com/') ||
    loweredLabel.includes('video')
  ) {
    return 'video';
  }

  return url ? 'website' : 'manual';
}

export function isTriedCellChecked(raw: string): boolean {
  const value = stripMarkdownFormatting(raw).trim();
  if (!value) return false;

  // Unchecked markers
  if (/^[-–—]$/.test(value)) return false;
  if (/^(?:[-*]\s*)?\[\s\]$/.test(value)) return false;
  if (/^(☐|no|false|n|not yet|unchecked|0)$/i.test(value)) return false;

  // Checked markers (Google Docs MD export emits [x] / - [x], plus text/emoji fallbacks)
  if (/^(?:[-*]\s*)?\[[xX]\]/.test(value)) return true;
  if (/[☑✅✓✔]/.test(value)) return true;
  if (/^(yes|y|true|tried|done|cooked|made|1)$/i.test(value)) return true;

  // ISO date or short date (e.g., 2026-12-27 or 12/27)
  if (/^\d{4}-\d{2}-\d{2}$/.test(value) || /^\d{1,2}\/\d{1,2}(?:\/\d{2,4})?$/.test(value)) {
    return true;
  }

  return false;
}

function normalizeHeader(cell: string): string {
  return stripMarkdownFormatting(cell)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

interface ColumnMap {
  title: number;
  link: number;
  flavorProfile: number;
  region: number;
  whyToTry: number;
  schedule: number;
  tried: number;
  notes: number;
}

function mapHeaderColumns(headerCells: string[]): ColumnMap | null {
  const normalized = headerCells.map(normalizeHeader);
  const findIdx = (predicate: (h: string) => boolean): number =>
    normalized.findIndex((h) => h.length > 0 && predicate(h));

  const title = findIdx((h) => h === 'title' || h.includes('recipe title') || h === 'recipe');
  const tried = findIdx((h) => h.includes('tried'));

  // Must at least look like the Recipes table (has Title and Tried columns)
  if (title === -1 || tried === -1) {
    return null;
  }

  return {
    title,
    link: findIdx((h) => h.includes('link') || h.includes('url') || h.includes('source')),
    flavorProfile: findIdx((h) => h.includes('flavor') || h.includes('flavour')),
    region: findIdx((h) => h.includes('region') || h.includes('cuisine')),
    whyToTry: findIdx((h) => h.includes('why')),
    schedule: findIdx((h) => h.includes('schedule')),
    tried,
    notes: findIdx((h) => h.includes('note')),
  };
}

/**
 * Parses the Markdown export of the Google Doc "Automation" tab.
 *
 * Handles:
 *  - Dynamic column mapping (survives the blank spacer column between Flavor Profile & Region)
 *  - Ignoring `## Scheduling` and `## Pantry` tables
 *  - `[x]` / `[ ]` checkbox states plus text/emoji/date fallbacks in `Tried?`
 *  - Preserving exact link labels (e.g., `Video (2:32)` vs `Video (10:24)`)
 *  - Extracting `## General tips` bullet list
 */
export function parseAutomationDocMarkdown(markdown: string): ParsedAutomationDoc {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const rows: ParsedDocRecipeRow[] = [];
  const tips: string[] = [];

  let inRecipesTable = false;
  let recipesTableFinished = false;
  let colMap: ColumnMap | null = null;
  let inGeneralTips = false;

  for (let i = 0; i < lines.length; i += 1) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    // Heading detection
    const headingMatch = trimmed.match(/^#{1,6}\s+(.+)$/);
    if (headingMatch) {
      const headingText = stripMarkdownFormatting(headingMatch[1]).toLowerCase();

      if (inRecipesTable) {
        inRecipesTable = false;
        recipesTableFinished = true;
      }

      if (headingText.includes('general tip')) {
        inGeneralTips = true;
      } else {
        inGeneralTips = false;
      }
      continue;
    }

    // Parse bullets inside `## General tips`
    if (inGeneralTips) {
      const bulletMatch = trimmed.match(/^(?:[-*+]|\d+\.)\s+(.+)$/);
      if (bulletMatch) {
        const cleanedTip = stripMarkdownFormatting(bulletMatch[1]);
        if (cleanedTip) tips.push(cleanedTip);
      }
      continue;
    }

    // Detect start of the Recipes table by matching header names (ignore Scheduling / Pantry)
    if (!inRecipesTable && !recipesTableFinished && trimmed.startsWith('|')) {
      const nextLine = (lines[i + 1] || '').trim();
      if (nextLine.startsWith('|') && isSeparatorRow(nextLine)) {
        const headers = splitMarkdownRow(trimmed);
        const mapped = mapHeaderColumns(headers);
        if (mapped) {
          colMap = mapped;
          inRecipesTable = true;
          i += 1; // Skip separator row
          continue;
        }
      }
    }

    // Parse data rows inside the Recipes table
    if (inRecipesTable && colMap) {
      if (!trimmed.startsWith('|')) {
        if (trimmed === '') {
          // End of table block
          inRecipesTable = false;
          recipesTableFinished = true;
        }
        continue;
      }

      if (isSeparatorRow(trimmed)) continue;

      const cells = splitMarkdownRow(trimmed);
      const getCell = (idx: number): string => (idx >= 0 && idx < cells.length ? cells[idx] : '');

      const rawTitle = stripMarkdownFormatting(getCell(colMap.title));
      if (!rawTitle) continue;

      const linkCell = getCell(colMap.link);
      const { url: sourceUrl, label: sourceLabel } = extractLinkInfo(linkCell);
      const sourceType = detectSourceType(sourceUrl, sourceLabel);

      const triedRaw = getCell(colMap.tried);
      const tried = isTriedCellChecked(triedRaw);

      rows.push({
        title: rawTitle,
        sourceUrl,
        sourceLabel,
        sourceType,
        flavorProfile: stripMarkdownFormatting(getCell(colMap.flavorProfile)),
        region: stripMarkdownFormatting(getCell(colMap.region)),
        whyToTry: stripMarkdownFormatting(getCell(colMap.whyToTry)),
        scheduleRaw: stripMarkdownFormatting(getCell(colMap.schedule)),
        triedRaw: stripMarkdownFormatting(triedRaw),
        tried,
        notes: stripMarkdownFormatting(getCell(colMap.notes)),
      });
    }
  }

  return {
    rows,
    triedRows: rows.filter((r) => r.tried),
    tips,
  };
}
