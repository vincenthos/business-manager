import { describe, expect, it } from "vitest";
import {
  bulkStatusSchema,
  createUserSchema,
  expenseSchema,
  invoiceItemInputSchema,
  shopSettingsSchema,
  stockItemSchema,
  timelineEntrySchema,
} from "@/lib/validation/schemas";
import { calculateInvoiceTotals } from "@/lib/invoice-math";

describe("validation boundaries", () => {
  it("rejects itemMarkupPct above the Decimal(5,2) ceiling", () => {
    const base = { name: "Shop" };
    expect(shopSettingsSchema.safeParse({ ...base, itemMarkupPct: 1000 }).success).toBe(false);
    expect(shopSettingsSchema.safeParse({ ...base, itemMarkupPct: 999.99 }).success).toBe(true);
  });

  it("bounds bulk id arrays", () => {
    const ids = Array.from({ length: 101 }, (_, i) => `id-${i}`);
    expect(bulkStatusSchema.safeParse({ ids, status: "DN" }).success).toBe(false);
    expect(bulkStatusSchema.safeParse({ ids: ["a"], status: "DN" }).success).toBe(true);
  });

  it("allows PART timeline entries without a stock item, keeping quantity rules when one is picked", () => {
    const base = { serviceRecordId: "sr-1", type: "PART", description: "Custom bracket", quantity: 1, unitPrice: 45000 };
    expect(timelineEntrySchema.safeParse(base).success).toBe(true);
    expect(timelineEntrySchema.safeParse({ ...base, stockItemId: "filter-1", quantity: 1.5 }).success).toBe(false);
  });

  it("does not require minutes for SERVICE timeline entries", () => {
    const res = timelineEntrySchema.safeParse({
      serviceRecordId: "sr-1",
      type: "SERVICE",
      description: "Inspection",
      quantity: 1,
      unitPrice: 150000,
    });
    expect(res.success).toBe(true);
  });

  it("rejects impossible calendar dates", () => {
    expect(
      expenseSchema.safeParse({ date: "2026-02-30", description: "X", amount: 100 }).success
    ).toBe(false);
    expect(
      expenseSchema.safeParse({ date: "2026-02-28", description: "X", amount: 100 }).success
    ).toBe(true);
  });

  it("rejects empty-string numerics instead of coercing them to 0", () => {
    const res = stockItemSchema.safeParse({
      name: "Oil",
      category: "Fluids",
      quantity: "",
      price: "",
    });
    expect(res.success).toBe(false);
  });

  it("rejects passwords longer than 72 bytes (bcrypt truncation guard)", () => {
    const res = createUserSchema.safeParse({
      username: "mechanic1",
      password: "x".repeat(73),
      role: "OPERATOR",
    });
    expect(res.success).toBe(false);
  });

  it("only allows a 0 price on OTHER and SERVICE timeline entries", () => {
    const base = { serviceRecordId: "sr-1", description: "Misc note" };
    expect(
      timelineEntrySchema.safeParse({ ...base, type: "OTHER", unitPrice: 0 }).success
    ).toBe(true);
    expect(
      timelineEntrySchema.safeParse({ ...base, type: "OTHER", unitPrice: 15000 }).success
    ).toBe(true);
    expect(
      timelineEntrySchema.safeParse({ ...base, type: "SERVICE", minutes: 30, unitPrice: 0 }).success
    ).toBe(true);
    expect(
      timelineEntrySchema.safeParse({
        ...base,
        type: "PART",
        stockItemId: "filter-1",
        quantity: 1,
        unitPrice: 0,
      }).success
    ).toBe(false);
  });

  it("allows OIL timeline entries without a stock item", () => {
    const base = { serviceRecordId: "sr-1", description: "Engine oil", unitPrice: 95000, quantity: 3.5 };
    expect(timelineEntrySchema.safeParse({ ...base, type: "OIL" }).success).toBe(true);
    expect(timelineEntrySchema.safeParse({ ...base, type: "OIL", stockItemId: "oil-1" }).success).toBe(true);
  });

  it("allows fractional quantities for consumables but not for parts", () => {    const base = { serviceRecordId: "sr-1", description: "Engine oil", unitPrice: 95000 };
    expect(
      timelineEntrySchema.safeParse({ ...base, type: "CONSUMABLE", stockItemId: "oil-1", quantity: 3.5 }).success
    ).toBe(true);
    expect(
      timelineEntrySchema.safeParse({ ...base, type: "PART", stockItemId: "filter-1", quantity: 1.5 }).success
    ).toBe(false);
    expect(
      stockItemSchema.safeParse({
        name: "Engine Oil (drum)",
        category: "Fluids",
        kind: "CONSUMABLE",
        unit: "L",
        quantity: 6.25,
        minStock: 4,
        price: 95000,
      }).success
    ).toBe(true);
    expect(
      stockItemSchema.safeParse({
        name: "Brake Pad Set",
        category: "Brakes",
        kind: "PART",
        unit: "pcs",
        quantity: 1.5,
        price: 280000,
      }).success
    ).toBe(false);
  });

  it("allows fractional consumable quantities on invoice lines", () => {
    expect(
      invoiceItemInputSchema.safeParse({
        type: "CONSUMABLE",
        description: "Engine oil",
        quantity: 3.5,
        unitPrice: 95000,
        stockItemId: "oil-1",
      }).success
    ).toBe(true);
    expect(
      invoiceItemInputSchema.safeParse({
        type: "PART",
        description: "Oil filter",
        quantity: 1.5,
        unitPrice: 45000,
        stockItemId: "filter-1",
      }).success
    ).toBe(false);
    const totals = calculateInvoiceTotals([{ quantity: 3.5, unitPrice: 95000 }], 0, 0);
    expect(totals.subtotal).toBe(332500);
  });

  it("lowercases usernames at validation time", () => {
    const res = createUserSchema.safeParse({
      username: "  MixedCase ",
      password: "password123",
      role: "OPERATOR",
    });
    expect(res.success).toBe(true);
    if (res.success) expect(res.data.username).toBe("mixedcase");
  });
});
