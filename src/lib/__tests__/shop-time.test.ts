import { describe, expect, it } from "vitest";
import {
  buildShopPeriodRange,
  shopYear,
  todayInShop,
  toShopDateInputValue,
  zonedMidnightToUtc,
} from "@/lib/shop-time";

const TZ = "Asia/Jakarta"; // UTC+7, no DST

describe("shop timezone math (Asia/Jakarta)", () => {
  it("local midnight maps to 17:00Z the previous day", () => {
    expect(zonedMidnightToUtc(2026, 2, 1, TZ).toISOString()).toBe("2026-01-31T17:00:00.000Z");
  });

  it("builds a Jakarta calendar-month period", () => {
    const range = buildShopPeriodRange(2026, 2, TZ);
    expect(range.start.toISOString()).toBe("2026-01-31T17:00:00.000Z");
    expect(range.end.toISOString()).toBe("2026-02-28T17:00:00.000Z");
  });

  it("builds a Jakarta calendar-year period", () => {
    const range = buildShopPeriodRange(2026, null, TZ);
    expect(range.start.toISOString()).toBe("2025-12-31T17:00:00.000Z");
    expect(range.end.toISOString()).toBe("2026-12-31T17:00:00.000Z");
  });

  it("todayInShop rolls over at Jakarta midnight, not UTC midnight", () => {
    // 2025-12-31T18:00Z is already 2026-01-01 01:00 in Jakarta.
    expect(todayInShop(TZ, new Date("2025-12-31T18:00:00.000Z"))).toBe("2026-01-01");
    // 2026-01-01T16:00Z is still 2026-01-01 23:00 in Jakarta.
    expect(todayInShop(TZ, new Date("2026-01-01T16:00:00.000Z"))).toBe("2026-01-01");
  });

  it("shopYear uses the Jakarta calendar year", () => {
    expect(shopYear(new Date("2025-12-31T17:30:00.000Z"), TZ)).toBe(2026);
    expect(shopYear(new Date("2026-12-31T16:30:00.000Z"), TZ)).toBe(2026);
  });

  it("toShopDateInputValue formats in-zone", () => {
    expect(toShopDateInputValue(new Date("2026-06-15T03:00:00.000Z"), TZ)).toBe("2026-06-15");
  });

  it("UTC timezone behaves like plain UTC boundaries", () => {
    const range = buildShopPeriodRange(2026, 2, "UTC");
    expect(range.start.toISOString()).toBe("2026-02-01T00:00:00.000Z");
    expect(range.end.toISOString()).toBe("2026-03-01T00:00:00.000Z");
  });
});
