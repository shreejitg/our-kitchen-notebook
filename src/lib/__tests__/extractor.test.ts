import { describe, expect, it } from 'vitest';
import {
  buildNotesFallback,
  computeDocSyncHash,
  splitNotesCoherently,
} from '../extractor/gemini-extractor';

describe('gemini-extractor helpers', () => {
  it('does not split sentences inside parentheses or break decimals', () => {
    const notes =
      "~15-20 mins total (IP Sauté adaptation of Chef Ajay Chopra's recipe; skip pressure cooking so beans don't turn mushy). Add 2.5 cups water. Cover loosely for 5-6 mins.";
    const parts = splitNotesCoherently(notes);

    expect(parts).toEqual([
      "~15-20 mins total (IP Sauté adaptation of Chef Ajay Chopra's recipe; skip pressure cooking so beans don't turn mushy).",
      'Add 2.5 cups water.',
      'Cover loosely for 5-6 mins.',
    ]);
  });

  it('returns warning on buildNotesFallback when provided', () => {
    const result = buildNotesFallback('First step. Second step.', 'test warning');
    expect(result.method).toBe('notes');
    expect(result.warning).toBe('test warning');
    expect(result.steps).toHaveLength(2);
  });

  it('computes deterministic sync hashes ignoring outer whitespace', () => {
    const a = computeDocSyncHash({
      sourceUrl: 'https://example.com/a',
      sourceLabel: 'Recipe',
      docNotes: 'Add salt',
    });
    const b = computeDocSyncHash({
      sourceUrl: '  https://example.com/a  ',
      sourceLabel: 'Recipe ',
      docNotes: 'Add salt\n',
    });
    expect(a).toBe(b);
  });
});
