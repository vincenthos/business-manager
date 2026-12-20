import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Role } from "@prisma/client";
import { db } from "@/lib/db";
import type { Actor } from "@/lib/auth";
import { createStockItem, listStockItems } from "@/services/stock.service";
import { createServiceRecord, deleteServiceRecord, addTimelineEntry } from "@/services/vehicles.service";
import { saveInvoiceDraft, transitionInvoiceStatus } from "@/services/invoice.service";
import { InvoiceItemType, InvoiceStatus, ServiceStatus, TimelineEntryType } from "@prisma/client";

/**
 * Integration tests against a REAL PostgreSQL test database.
 * They are skipped unless TEST_DATABASE_URL is set AND names a `test` database,
 * so the developer database can never be wiped by accident.
 * CI provides an ephemeral Postgres (see .github/workflows/ci.yml).
 */
const testUrl = process.env.TEST_DATABASE_URL ?? "";
const enabled = /test/.test(testUrl.split("/").pop()?.split("?")[0] ?? "");

describe.skipIf(!enabled)("lifecycle integrity (integration)", () => {
  let actor: Actor;
  let userId = "";
  let stockId = "";
  let recordId = "";
  let invoiceId = "";
  const stamp = Date.now();

  beforeAll(async () => {
    const user = await db.user.create({
      data: {
        username: `it-admin-${stamp}`,
        passwordHash: "integration-test-only",
        role: Role.ADMIN,
      },
    });
    userId = user.id;
    actor = { id: user.id, username: user.username, role: Role.ADMIN, ip: null };
  });

  afterAll(async () => {
    // Delete children before parents (works with both Restrict and Cascade FKs).
    if (stockId) await db.stockMovement.deleteMany({ where: { stockItemId: stockId } }).catch(() => {});
    if (invoiceId) await db.invoice.deleteMany({ where: { id: invoiceId } }).catch(() => {});
    if (recordId) await db.serviceRecord.deleteMany({ where: { id: recordId } }).catch(() => {});
    if (stockId) await db.stockItem.deleteMany({ where: { id: stockId } }).catch(() => {});
    if (userId) await db.user.deleteMany({ where: { id: userId } }).catch(() => {});
    await db.$disconnect().catch(() => {});
  });

  it("PART timeline use deducts stock and record deletion restores it", async () => {
    const item = await createStockItem(
      { name: `IT Oil ${stamp}`, tags: "", kind: "PART" as const, quality: "NEW" as const, unit: "pcs", quantity: 10, minStock: 0, price: 95000, description: "" },
      actor
    );
    stockId = item.id;

    const record = await createServiceRecord(
      {
        ownerName: "Integration Tester",
        ownerAddress: "",
        ownerContact: "",
        plate: `IT ${stamp} AB`,
        brand: "TestBrand",
        type: "Sedan",
        color: "Red",
        status: ServiceStatus.IP,
        concern: "integration",
        findings: "",
        handled: "",
      },
      actor
    );
    recordId = record.id;

    await addTimelineEntry(
      {
        serviceRecordId: record.id,
        type: TimelineEntryType.PART,
        description: "Engine oil",
        stockItemId: stockId,
        quantity: 2,
        unitPrice: 95000,
      },
      actor
    );

    // Service entries need no minutes and no stock item.
    await addTimelineEntry(
      {
        serviceRecordId: record.id,
        type: TimelineEntryType.SERVICE,
        description: "Oil change service",
        minutes: 0,
        quantity: 1,
        unitPrice: 150000,
      },
      actor
    );

    const afterUse = await db.stockItem.findUniqueOrThrow({ where: { id: stockId } });
    expect(Number(afterUse.quantity)).toBe(8);

    await deleteServiceRecord(record.id, actor);
    recordId = "";

    const afterDelete = await db.stockItem.findUniqueOrThrow({ where: { id: stockId } });
    expect(Number(afterDelete.quantity)).toBe(10);
  });

  it("issuing an invoice deducts PART stock and voiding restores it", async () => {
    const invoice = await saveInvoiceDraft(
      {
        date: "2026-12-01",
        customerName: "Integration Tester",
        customerAddress: "",
        customerContact: "",
        vehiclePlate: "",
        vehicleBrand: "",
        vehicleType: "",
        vehicleColor: "",
        notes: "",
        discount: 0,
        tax: 0,
        items: [
          {
            type: InvoiceItemType.PART,
            description: "Engine oil",
            quantity: 3,
            unitPrice: 95000,
            stockItemId: stockId,
          },
        ],
      },
      actor
    );
    invoiceId = invoice.id;

    await transitionInvoiceStatus(invoice.id, InvoiceStatus.ISSUED, actor);
    const afterIssue = await db.stockItem.findUniqueOrThrow({ where: { id: stockId } });
    expect(Number(afterIssue.quantity)).toBe(7);

    await transitionInvoiceStatus(invoice.id, InvoiceStatus.VOID, actor);
    const afterVoid = await db.stockItem.findUniqueOrThrow({ where: { id: stockId } });
    expect(Number(afterVoid.quantity)).toBe(10);

    // PAID is terminal: PAID->VOID must be rejected.
    await expect(transitionInvoiceStatus(invoice.id, InvoiceStatus.PAID, actor)).rejects.toThrow();
  });

  it("consumable usage deducts fractional amounts and record deletion restores them", async () => {
    let consumableInvoiceId = "";
    const consumable = await createStockItem(
      {
        name: `IT Engine Oil ${stamp}`,
        tags: "",
        kind: "CONSUMABLE" as const,
        quality: "NEW" as const,
        unit: "L",
        quantity: 20,
        minStock: 4,
        price: 95000,
        description: "",
      },
      actor
    );

    try {
      const record = await createServiceRecord(
        {
          ownerName: "Integration Tester",
          ownerAddress: "",
          ownerContact: "",
          plate: `IT OIL ${stamp} AB`,
          brand: "TestBrand",
          type: "Hatchback",
          color: "Black",
          status: ServiceStatus.IP,
          concern: "oil change",
          findings: "",
          handled: "",
        },
        actor
      );

      await addTimelineEntry(
        {
          serviceRecordId: record.id,
          type: TimelineEntryType.CONSUMABLE,
          description: "Engine oil 5W-30",
          stockItemId: consumable.id,
          quantity: 3.5,
          unitPrice: 95000,
        },
        actor
      );

      const afterUse = await db.stockItem.findUniqueOrThrow({ where: { id: consumable.id } });
      expect(Number(afterUse.quantity)).toBe(16.5);

      // Invoice copied from the timeline is pre-deducted: issuing and voiding
      // it must NOT move stock again.
      const draft = await saveInvoiceDraft(
        {
          date: "2026-12-01",
          customerName: "Integration Tester",
          customerAddress: "",
          customerContact: "",
          vehiclePlate: "",
          vehicleBrand: "",
          vehicleType: "",
          vehicleColor: "",
          notes: "",
          discount: 0,
          tax: 0,
          items: [
            {
              type: "CONSUMABLE" as const,
              description: "Engine oil 5W-30",
              quantity: 3.5,
              unitPrice: 95000,
              stockItemId: consumable.id,
              preDeducted: true,
            },
          ],
        },
        actor
      );
      consumableInvoiceId = draft.id;
      await transitionInvoiceStatus(draft.id, InvoiceStatus.ISSUED, actor);
      const afterIssue = await db.stockItem.findUniqueOrThrow({ where: { id: consumable.id } });
      expect(Number(afterIssue.quantity)).toBe(16.5);
      await transitionInvoiceStatus(draft.id, InvoiceStatus.VOID, actor);
      const afterVoid = await db.stockItem.findUniqueOrThrow({ where: { id: consumable.id } });
      expect(Number(afterVoid.quantity)).toBe(16.5);

      await deleteServiceRecord(record.id, actor);

      const afterDelete = await db.stockItem.findUniqueOrThrow({ where: { id: consumable.id } });
      expect(Number(afterDelete.quantity)).toBe(20);
    } finally {
      await db.stockMovement.deleteMany({ where: { stockItemId: consumable.id } }).catch(() => {});
      await db.invoice.deleteMany({ where: { id: consumableInvoiceId } }).catch(() => {});
      await db.stockItem.deleteMany({ where: { id: consumable.id } }).catch(() => {});
    }
  });
  it("stock search matches tags and requires every term", async () => {
    const item = await createStockItem(
      {
        name: "Brake Pad Avanza",
        kind: "PART" as const,
        quality: "NEW" as const,
        tags: "Toyota, Avanza, Toyota",
        unit: "pcs",
        quantity: 3,
        minStock: 0,
        price: 1000,
        description: "",
      },
      actor
    );
    try {
      const byBrand = await listStockItems("Toyota");
      expect(byBrand.items.some((i) => i.id === item.id)).toBe(true);
      const byModel = await listStockItems("avanza");
      expect(byModel.items.some((i) => i.id === item.id)).toBe(true);
      const byBoth = await listStockItems("toyota avanza");
      expect(byBoth.items.some((i) => i.id === item.id)).toBe(true);
      const byWrong = await listStockItems("toyota honda");
      expect(byWrong.items.some((i) => i.id === item.id)).toBe(false);
      // tags are normalized (trimmed + de-duplicated) on save
      expect(item.tags).toBe("Toyota, Avanza");
    } finally {
      await db.stockItem.delete({ where: { id: item.id } }).catch(() => {});
    }
  });
});
