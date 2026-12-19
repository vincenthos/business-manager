import { cache } from "react";
import { db } from "@/lib/db";

/**
 * Single source of truth for shop timezone handling.
 * All date boundaries (period ranges, invoice year, date-input defaults)
 * go through here so finance/invoices/UI can never disagree about "today".
 */

export const DEFAULT_TIMEZONE = "Asia/Jakarta";
export const DEFAULT_LOCALE = "id-ID";

/** Shop timezone from ShopSettings (singleton row), falling back to Asia/Jakarta. Request-cached. */
export const getShopTimezone = cache(async (): Promise<string> => {
  try {
    const settings = await db.shopSettings.findUnique({
      where: { id: 1 },
      select: { timezone: true },
    });
    return settings?.timezone?.trim() || DEFAULT_TIMEZONE;
  } catch {
    return DEFAULT_TIMEZONE;
  }
});

/** Milliseconds offset of `timeZone` at instant `at` (positive = east of UTC). Pure. */
export function timezoneOffsetMs(timeZone: string, at: Date): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(at);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return asUtc - at.getTime();
}

/** UTC instant of local midnight (00:00 in `timeZone`) on year/month/day. Pure. */
export function zonedMidnightToUtc(year: number, month: number, day: number, timeZone: string): Date {
  const guess = Date.UTC(year, month - 1, day, 0, 0, 0, 0);
  // Two refinement passes handle DST-style offset changes near midnight.
  let utc = guess - timezoneOffsetMs(timeZone, new Date(guess));
  utc = guess - timezoneOffsetMs(timeZone, new Date(utc));
  return new Date(utc);
}

/** Period boundaries [start, end) for a year+optional month in the shop timezone. Pure. */
export function buildShopPeriodRange(
  year: number,
  month: number | null | undefined,
  timeZone: string
): { start: Date; end: Date } {
  const safeYear = Math.max(2000, Math.min(2100, Math.trunc(year)));
  if (month && month >= 1 && month <= 12) {
    return {
      start: zonedMidnightToUtc(safeYear, month, 1, timeZone),
      end: zonedMidnightToUtc(month === 12 ? safeYear + 1 : safeYear, month === 12 ? 1 : month + 1, 1, timeZone),
    };
  }
  return {
    start: zonedMidnightToUtc(safeYear, 1, 1, timeZone),
    end: zonedMidnightToUtc(safeYear + 1, 1, 1, timeZone),
  };
}

/** Calendar year of `date` in the shop timezone (for invoice numbers). Pure. */
export function shopYear(date: Date, timeZone: string): number {
  return Number(
    new Intl.DateTimeFormat("en-US", { year: "numeric", timeZone }).format(date)
  );
}

/** `YYYY-MM-DD` of `date` in the shop timezone (for <input type="date"> values). Pure. */
export function toShopDateInputValue(date: Date, timeZone: string): string {
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

/** Today's date-input value in the shop timezone. Pure given `now`. */
export function todayInShop(timeZone: string, now: Date = new Date()): string {
  return toShopDateInputValue(now, timeZone);
}
