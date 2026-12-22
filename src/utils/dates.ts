/**
 * Business-timezone-aware date normalization and half-open interval helpers.
 * Defaults to Asia/Kolkata (+05:30) for Solicio's Indian SMB accounting model.
 */

const DEFAULT_TZ_OFFSET_MINUTES = 330; // IST (+05:30)

/**
 * Formats a Date as YYYY-MM-DD in the business timezone (defaults to IST +05:30).
 * Safe to use on both Node.js servers (often UTC) and browsers so cache keys and
 * SSR defaults match the Indian business day.
 */
export function formatBusinessDateYMD(
  date = new Date(),
  tzOffsetMinutes = DEFAULT_TZ_OFFSET_MINUTES
): string {
  const shifted = new Date(date.getTime() + tzOffsetMinutes * 60_000);
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const day = String(shifted.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Formats a Date as YYYY-MM-DD in local time (avoiding UTC shift from toISOString()).
 */
export function formatLocalDateYMD(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Parses a YYYY-MM-DD string (or ISO timestamp) into a UTC Date representing
 * the start of that calendar day in the business timezone.
 */
export function parseBusinessDayStart(
  input: string,
  tzOffsetMinutes = DEFAULT_TZ_OFFSET_MINUTES
): Date {
  const ymdMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(input.trim());
  if (ymdMatch) {
    const year = Number(ymdMatch[1]);
    const month = Number(ymdMatch[2]) - 1;
    const day = Number(ymdMatch[3]);
    const utcMidnight = Date.UTC(year, month, day, 0, 0, 0, 0);
    return new Date(utcMidnight - tzOffsetMinutes * 60_000);
  }

  const parsed = new Date(input);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error(`Invalid date: ${input}`);
  }
  return parsed;
}

/**
 * Builds a half-open [startInclusive, endExclusive) interval for a date range.
 * When `to` is YYYY-MM-DD, `endExclusive` is the start of the NEXT business day,
 * ensuring all records on the `to` day are included without boundary overlap.
 */
export function buildHalfOpenDateRange(
  from: string,
  to: string,
  tzOffsetMinutes = DEFAULT_TZ_OFFSET_MINUTES
): { startInclusive: Date; endExclusive: Date; dayCount: number } {
  const startInclusive = parseBusinessDayStart(from, tzOffsetMinutes);

  const toTrimmed = to.trim();
  const isYMD = /^\d{4}-\d{2}-\d{2}$/.test(toTrimmed);
  const toStart = parseBusinessDayStart(toTrimmed, tzOffsetMinutes);
  const endExclusive = isYMD
    ? new Date(toStart.getTime() + 86_400_000)
    : new Date(toStart.getTime() + 1);

  if (endExclusive <= startInclusive) {
    throw new Error("End date must be on or after start date");
  }

  const dayCount = Math.max(
    1,
    Math.ceil((endExclusive.getTime() - startInclusive.getTime()) / 86_400_000)
  );

  return { startInclusive, endExclusive, dayCount };
}

/**
 * Computes the start of the current week (Monday 00:00:00) in the business timezone.
 */
export function startOfBusinessWeek(
  now = new Date(),
  tzOffsetMinutes = DEFAULT_TZ_OFFSET_MINUTES
): Date {
  const shifted = new Date(now.getTime() + tzOffsetMinutes * 60_000);
  const dayOfWeek = shifted.getUTCDay(); // 0 = Sun, 1 = Mon, ...
  const daysSinceMonday = (dayOfWeek + 6) % 7;
  const mondayUtcMidnight = Date.UTC(
    shifted.getUTCFullYear(),
    shifted.getUTCMonth(),
    shifted.getUTCDate() - daysSinceMonday,
    0,
    0,
    0,
    0
  );
  return new Date(mondayUtcMidnight - tzOffsetMinutes * 60_000);
}
