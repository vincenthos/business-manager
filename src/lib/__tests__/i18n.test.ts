import { describe, expect, it } from "vitest";
import { dictionaries, isLocale } from "@/lib/i18n/dictionaries";

function leafKeys(value: unknown, prefix = ""): string[] {
  if (value === null || typeof value !== "object") return [prefix];
  return Object.entries(value as Record<string, unknown>).flatMap(([key, child]) =>
    leafKeys(child, prefix ? `${prefix}.${key}` : key)
  );
}

describe("i18n dictionaries", () => {
  it("en and id have identical leaf keys", () => {
    expect(leafKeys(dictionaries.id).sort()).toEqual(leafKeys(dictionaries.en).sort());
  });

  it("has 12 month names in both locales", () => {
    expect(dictionaries.en.finance.months).toHaveLength(12);
    expect(dictionaries.id.finance.months).toHaveLength(12);
  });

  it("validates locale codes", () => {
    expect(isLocale("en")).toBe(true);
    expect(isLocale("id")).toBe(true);
    expect(isLocale("fr")).toBe(false);
    expect(isLocale(undefined)).toBe(false);
    expect(isLocale(null)).toBe(false);
  });

  it("interpolated strings work in both locales", () => {
    expect(dictionaries.en.common.pageInfo(2, 5, 42)).toContain("2");
    expect(dictionaries.id.common.pageInfo(2, 5, 42)).toContain("dari");
    expect(dictionaries.id.vehicles.deleteConfirm).toContain("Hapus");
  });
});
