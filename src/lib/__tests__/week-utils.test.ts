import { describe, expect, it } from 'vitest';
import {
  getPlanningWeekStart,
  getRatingPromptCutoffWeekStart,
  isWeekReadyForRating,
} from '../weekly/week-utils';

describe('weekly date and rating cutoff helpers', () => {
  it('maps Friday, Saturday, and Sunday (ET) to the same Sunday week_start', () => {
    const friday = new Date('2027-01-01T17:00:00Z'); // Fri 12:00 PM EST
    const saturday = new Date('2027-01-02T17:00:00Z'); // Sat 12:00 PM EST
    const sunday = new Date('2027-01-03T17:00:00Z'); // Sun 12:00 PM EST

    expect(getPlanningWeekStart(friday)).toBe('2027-01-03');
    expect(getPlanningWeekStart(saturday)).toBe('2027-01-03');
    expect(getPlanningWeekStart(sunday)).toBe('2027-01-03');
  });

  it('computes the rating prompt cutoff as 5 days prior in ET', () => {
    expect(getRatingPromptCutoffWeekStart(new Date('2027-01-01T17:00:00Z'))).toBe('2026-12-27');
    expect(getRatingPromptCutoffWeekStart(new Date('2027-01-07T17:00:00Z'))).toBe('2027-01-02');
    expect(getRatingPromptCutoffWeekStart(new Date('2027-01-08T17:00:00Z'))).toBe('2027-01-03');
    expect(getRatingPromptCutoffWeekStart(new Date('2027-01-09T17:00:00Z'))).toBe('2027-01-04');
  });

  it('holds meals from week of 2027-01-03 until next Friday (2027-01-08)', () => {
    const weekStart = '2027-01-03';
    const notReadyDates = [
      '2027-01-01T17:00:00Z', // Fri (picked/staged)
      '2027-01-02T17:00:00Z', // Sat
      '2027-01-03T17:00:00Z', // Sun (groceries ordered)
      '2027-01-04T17:00:00Z', // Mon
      '2027-01-05T17:00:00Z', // Tue
      '2027-01-06T17:00:00Z', // Wed
      '2027-01-07T17:00:00Z', // Thu
    ];

    for (const iso of notReadyDates) {
      expect(isWeekReadyForRating(weekStart, new Date(iso))).toBe(false);
    }

    expect(isWeekReadyForRating(weekStart, new Date('2027-01-08T17:00:00Z'))).toBe(true); // Next Fri
    expect(isWeekReadyForRating(weekStart, new Date('2027-01-09T17:00:00Z'))).toBe(true); // Sat
  });
});
