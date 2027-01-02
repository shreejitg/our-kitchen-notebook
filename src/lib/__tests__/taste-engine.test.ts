import { describe, expect, it } from 'vitest';
import { computeTemporalCooldowns } from '../weekly/taste-engine';
import { getPlanningWeekStart } from '../weekly/week-utils';

describe('temporal taste engine', () => {
  it('triggers a 6-week cooldown after 2 recent tofu rejections and expires old cooldowns', () => {
    const now = new Date('2027-01-15T18:00:00Z');
    const cooldowns = computeTemporalCooldowns({
      now,
      existingCooldowns: [
        {
          ingredient: 'eggplant',
          reason: 'Old cooldown',
          muted_until: '2026-12-30', // expired
          rejections: 2,
        },
      ],
      signals: [
        {
          text: 'Crispy Tofu Curry',
          reason: 'Not craving tofu right now',
          occurredAt: '2027-01-03',
        },
        {
          text: 'Tofu Palak',
          reason: 'Not craving tofu right now',
          occurredAt: '2027-01-10',
        },
        {
          text: 'Old Paneer Tikka',
          reason: 'Skipped',
          occurredAt: '2026-10-01', // outside 42-day lookback window
        },
      ],
    });

    expect(cooldowns).toHaveLength(1);
    expect(cooldowns[0].ingredient).toBe('tofu');
    expect(cooldowns[0].rejections).toBe(2);
    expect(cooldowns[0].muted_until).toBe('2027-02-26');
  });

  it('aligns Friday picks and Sunday cart runs to the exact same week_start Sunday', () => {
    // Friday Jan 8, 2027 at 3:45 PM EST (20:45 UTC) -> Sunday Jan 10, 2027
    const friday = new Date('2027-01-08T20:45:00Z');
    // Sunday Jan 10, 2027 at 7:30 AM EST (12:30 UTC) -> Sunday Jan 10, 2027
    const sunday = new Date('2027-01-10T12:30:00Z');

    expect(getPlanningWeekStart(friday)).toBe('2027-01-10');
    expect(getPlanningWeekStart(sunday)).toBe('2027-01-10');
  });
});
