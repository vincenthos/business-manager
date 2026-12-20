import { describe, expect, it } from "vitest";
import { Role } from "@prisma/client";
import { calculateInvoiceTotals, formatInvoiceNumber } from "@/services/invoice.service";
import { buildPeriodRange } from "@/services/finance.service";
import { assertCanDeleteUser } from "@/services/admin.service";
import { formatPlate, isValidPlate, normalizePlate } from "@/lib/format";

describe("invoice calculations", () => {
  it("calculates subtotal, clamped discount, tax, and total accurately", () => {
    const result = calculateInvoiceTotals(
      [
        { quantity: 2, unitPrice: 100000 },
        { quantity: 1, unitPrice: 50000 },
      ],
      30000,
      22000
    );
    expect(result.itemTotals).toEqual([200000, 50000]);
    expect(result.subtotal).toBe(250000);
    expect(result.discount).toBe(30000);
    expect(result.tax).toBe(22000);
    expect(result.total).toBe(242000);
  });

  it("clamps discount so total cannot go negative from discount", () => {
    const result = calculateInvoiceTotals([{ quantity: 1, unitPrice: 10000 }], 99999, 0);
    expect(result.discount).toBe(10000);
    expect(result.total).toBe(0);
  });

  it("formats sequential invoice numbers", () => {
    expect(formatInvoiceNumber("inv", 2026, 7)).toBe("INV-2026-0007");
    expect(formatInvoiceNumber("AFX", 2026, 12345)).toBe("AFX-2026-12345");
  });
});

describe("finance period boundaries", () => {
  it("builds exact UTC month range", () => {
    const range = buildPeriodRange(2026, 2);
    expect(range.start.toISOString()).toBe("2026-02-01T00:00:00.000Z");
    expect(range.end.toISOString()).toBe("2026-03-01T00:00:00.000Z");
  });

  it("builds exact UTC full-year range when month omitted", () => {
    const range = buildPeriodRange(2026, null);
    expect(range.start.toISOString()).toBe("2026-01-01T00:00:00.000Z");
    expect(range.end.toISOString()).toBe("2027-01-01T00:00:00.000Z");
  });
});

describe("admin user deletion guard", () => {
  it("prevents deleting own account", () => {
    expect(() =>
      assertCanDeleteUser({
        actorId: "u1",
        targetId: "u1",
        targetRole: Role.ADMIN,
        adminCount: 2,
      })
    ).toThrow(/own account/i);
  });

  it("prevents deleting the last admin", () => {
    expect(() =>
      assertCanDeleteUser({
        actorId: "u1",
        targetId: "u2",
        targetRole: Role.ADMIN,
        adminCount: 1,
      })
    ).toThrow(/last admin/i);
  });

  it("allows deleting another admin when more than one exists", () => {
    expect(() =>
      assertCanDeleteUser({
        actorId: "u1",
        targetId: "u2",
        targetRole: Role.ADMIN,
        adminCount: 2,
      })
    ).not.toThrow();
  });

  it("allows deleting a regular user even with one admin", () => {
    expect(() =>
      assertCanDeleteUser({
        actorId: "u1",
        targetId: "u2",
        targetRole: Role.MECHANIC,
        adminCount: 1,
      })
    ).not.toThrow();
  });
});

describe("plate normalization", () => {
  it("uppercases and strips everything except letters and digits", () => {
    expect(normalizePlate("  b 1234 xyz ")).toBe("B1234XYZ");
    expect(normalizePlate("ab-1234-cd")).toBe("AB1234CD");
  });

  it("requires letters at both ends with digits in between", () => {
    expect(isValidPlate("AB-1234-CD")).toBe(true);
    expect(isValidPlate("B 1234 XYZ")).toBe(true);
    expect(isValidPlate("1234 AB")).toBe(false);
    expect(isValidPlate("AB 1234")).toBe(false);
    expect(isValidPlate("ABCD")).toBe(false);
  });

  it("formats stored plates with system dashes", () => {
    expect(formatPlate("AB1234CD")).toBe("AB-1234-CD");
    expect(formatPlate("B1234XYZ")).toBe("B-1234-XYZ");
    expect(formatPlate("NOT A PLATE")).toBe("NOT A PLATE");
  });
});
