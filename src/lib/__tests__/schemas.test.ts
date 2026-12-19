import { describe, expect, it } from "vitest";
import {
  bulkStatusSchema,
  createUserSchema,
  expenseSchema,
  shopSettingsSchema,
  stockItemSchema,
  timelineEntrySchema,
} from "@/lib/validation/schemas";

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

  it("requires a stock item for PART timeline entries", () => {
    const res = timelineEntrySchema.safeParse({
      serviceRecordId: "sr-1",
      type: "PART",
      description: "Oil filter",
      quantity: 1,
      unitPrice: 45000,
    });
    expect(res.success).toBe(false);
  });

  it("requires at least 1 minute for LABOR timeline entries", () => {
    const res = timelineEntrySchema.safeParse({
      serviceRecordId: "sr-1",
      type: "LABOR",
      description: "Inspection",
      minutes: 0,
      quantity: 1,
      unitPrice: 0,
    });
    expect(res.success).toBe(false);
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
      role: "USER",
    });
    expect(res.success).toBe(false);
  });

  it("lowercases usernames at validation time", () => {
    const res = createUserSchema.safeParse({
      username: "  MixedCase ",
      password: "password123",
      role: "USER",
    });
    expect(res.success).toBe(true);
    if (res.success) expect(res.data.username).toBe("mixedcase");
  });
});
