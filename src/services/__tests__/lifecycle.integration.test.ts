import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Role } from "@prisma/client";
import { db } from "@/lib/db";
import type { Actor } from "@/lib/auth";
import { createStockItem } from "@/services/stock.service";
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
      { name: `IT Oil ${stamp}`, category: "Test", quantity: 10, price: 95000, description: "" },
      actor
    );
    stockId = item.id;

    const record = await createServiceRecord(
      {
        ownerName: "Integration Tester",
        ownerAddress: "",
        ownerContact: "",
        plate: `IT ${stamp}`,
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

    const afterUse = await db.stockItem.findUniqueOrThrow({ where: { id: stockId } });
    expect(afterUse.quantity).toBe(8);

    await deleteServiceRecord(record.id, actor);
    recordId = "";

    const afterDelete = await db.stockItem.findUniqueOrThrow({ where: { id: stockId } });
    expect(afterDelete.quantity).toBe(10);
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
    expect(afterIssue.quantity).toBe(7);

    await transitionInvoiceStatus(invoice.id, InvoiceStatus.VOID, actor);
    const afterVoid = await db.stockItem.findUniqueOrThrow({ where: { id: stockId } });
    expect(afterVoid.quantity).toBe(10);

    // PAID is terminal: PAID->VOID must be rejected.
    await expect(transitionInvoiceStatus(invoice.id, InvoiceStatus.PAID, actor)).rejects.toThrow();
  });
});
