import { describe, expect, it } from "vitest";
import {
  buildHalfOpenDateRange,
  formatLocalDateYMD,
  parseBusinessDayStart,
  startOfBusinessWeek,
} from "@/src/utils/dates";

describe("date utilities (IST +05:30)", () => {
  it("formats local YYYY-MM-DD without UTC shift", () => {
    // Local midnight on Jan 15, 2026
    const localMidnight = new Date(2026, 0, 15, 0, 5, 0);
    expect(formatLocalDateYMD(localMidnight)).toBe("2026-01-15");
  });

  it("parses YYYY-MM-DD as IST 00:00:00 (previous day 18:30 UTC)", () => {
    const start = parseBusinessDayStart("2026-03-10");
    expect(start.toISOString()).toBe("2026-03-09T18:30:00.000Z");
  });

  it("builds a half-open interval covering the full end day and accurate dayCount", () => {
    const { startInclusive, endExclusive, dayCount } = buildHalfOpenDateRange(
      "2026-03-01",
      "2026-03-07"
    );
    expect(startInclusive.toISOString()).toBe("2026-02-28T18:30:00.000Z");
    expect(endExclusive.toISOString()).toBe("2026-03-07T18:30:00.000Z");
    expect(dayCount).toBe(7);
  });

  it("supports single-day range from == to", () => {
    const { startInclusive, endExclusive, dayCount } = buildHalfOpenDateRange(
      "2026-12-31",
      "2026-12-31"
    );
    expect(endExclusive.getTime() - startInclusive.getTime()).toBe(86_400_000);
    expect(dayCount).toBe(1);
  });

  it("throws when end date is before start date or invalid", () => {
    expect(() => buildHalfOpenDateRange("2026-03-10", "2026-03-01")).toThrow();
    expect(() => parseBusinessDayStart("not-a-date")).toThrow();
  });

  it("computes start of business week (Monday 00:00 IST)", () => {
    // Wednesday 2026-04-08 10:00 IST -> 2026-04-08T04:30:00Z
    const wednesday = new Date("2026-04-08T04:30:00.000Z");
    const weekStart = startOfBusinessWeek(wednesday);
    // Monday 2026-04-06 00:00 IST -> 2026-04-05T18:30:00.000Z
    expect(weekStart.toISOString()).toBe("2026-04-05T18:30:00.000Z");
  });
});
