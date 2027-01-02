/**
 * Returns the YYYY-MM-DD date string of the upcoming Sunday (or today if Sunday)
 * in America/New_York timezone.
 *
 * This guarantees that Friday's recommendation run (`3:45–4:45 PM ET`) and
 * Sunday's grocery staging run (`7:30–8:30 AM ET`) ALWAYS share the exact same
 * `week_start` key!
 */
export function getPlanningWeekStart(referenceDate = new Date()): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const etDateStr = formatter.format(referenceDate); // YYYY-MM-DD
  const [year, month, day] = etDateStr.split('-').map(Number);
  const utcDate = new Date(Date.UTC(year, month - 1, day));
  const dayOfWeek = utcDate.getUTCDay(); // 0 = Sun, 1 = Mon, ..., 5 = Fri, 6 = Sat

  // Friday (5) -> +2 days (Sunday), Saturday (6) -> +1 day (Sunday),
  // Sunday (0) -> 0 days, Mon-Thu (1..4) -> upcoming Sunday (7 - dayOfWeek)
  const daysUntilSunday = dayOfWeek === 0 ? 0 : 7 - dayOfWeek;
  utcDate.setUTCDate(utcDate.getUTCDate() + daysUntilSunday);

  return formatUtcDate(utcDate);
}

export function getTodayDateEt(referenceDate = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(referenceDate);
}

export function getDayOfWeekEt(referenceDate = new Date()): number {
  const etDateStr = getTodayDateEt(referenceDate);
  const [year, month, day] = etDateStr.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

export function addDaysIso(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  const d = new Date(Date.UTC(year, month - 1, day));
  d.setUTCDate(d.getUTCDate() + days);
  return formatUtcDate(d);
}

/**
 * Returns the latest `week_start` (Sunday) whose meals are ready to be rated.
 * Because meals are planned for the week beginning Sunday (`week_start`),
 * they become due for rating on the following Friday (`today >= week_start + 5 days`).
 */
export function getRatingPromptCutoffWeekStart(referenceDate = new Date()): string {
  return addDaysIso(getTodayDateEt(referenceDate), -5);
}

export function isWeekReadyForRating(
  weekStartIso: string,
  referenceDate = new Date()
): boolean {
  return weekStartIso <= getRatingPromptCutoffWeekStart(referenceDate);
}

export function formatUtcDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatReadableWeek(weekStartIso: string): string {
  const [year, month, day] = weekStartIso.split('-').map(Number);
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.toLocaleDateString('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}
