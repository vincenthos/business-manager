import { InvoiceItemType, InvoiceStatus, Prisma, StockMovementType } from "@prisma/client";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { logAudit } from "@/lib/audit";
import { assertCan, type Actor } from "@/lib/auth";
import { shopYear, DEFAULT_TIMEZONE } from "@/lib/shop-time";
import {
  calculateInvoiceTotals,
  formatInvoiceNumber,
  sanitizeQuantity,
  sanitizeUnitPrice,
  type InvoiceItemCalculationInput,
  type InvoiceTotals,
} from "@/lib/invoice-math";
import { adjustStockQuantityTx, normalizePage, type PageParams, type PagedResult } from "@/services/stock.service";

export { calculateInvoiceTotals, formatInvoiceNumber };
export type { InvoiceItemCalculationInput, InvoiceTotals };

/** Legal invoice status transitions. PAID is terminal (no PAID->VOID; see plan D3). */
export const INVOICE_TRANSITIONS: Record<InvoiceStatus, InvoiceStatus[]> = {
  [InvoiceStatus.DRAFT]: [InvoiceStatus.ISSUED, InvoiceStatus.VOID],
  [InvoiceStatus.ISSUED]: [InvoiceStatus.PAID, InvoiceStatus.VOID],
  [InvoiceStatus.PAID]: [],
  [InvoiceStatus.VOID]: [],
};

async function nextInvoiceNumberTx(tx: Prisma.TransactionClient, year: number, prefix: string) {
  const seq = await tx.invoiceSequence.upsert({
    where: { year },
    update: { lastNo: { increment: 1 } },
    create: { year, lastNo: 1 },
  });
  return formatInvoiceNumber(prefix, year, seq.lastNo);
}

type InvoiceListItem = Prisma.InvoiceGetPayload<{
  include: { _count: { select: { items: true } } };
}>;

export async function listInvoices(
  status?: InvoiceStatus,
  params?: PageParams
): Promise<PagedResult<InvoiceListItem>> {
  const { page, pageSize, skip } = normalizePage(params, 25);
  const where = status ? { status } : undefined;

  const [items, total] = await Promise.all([
    db.invoice.findMany({
      where,
      include: { _count: { select: { items: true } } },
      orderBy: { createdAt: "desc" },
      skip,
      take: pageSize,
    }),
    db.invoice.count({ where }),
  ]);

  return { items, total, page, pageSize };
}

export async function getInvoice(id: string) {
  return db.invoice.findUnique({
    where: { id },
    include: { items: { orderBy: { sortOrder: "asc" } } },
  });
}

export async function saveInvoiceDraft(
  data: {
    id?: string;
    serviceRecordId?: string | null;
    date: string;
    customerName: string;
    customerAddress: string;
    customerContact: string;
    vehiclePlate: string;
    vehicleBrand: string;
    vehicleType: string;
    vehicleColor: string;
    notes: string;
    discount: number;
    tax: number;
    items: Array<{
      type: InvoiceItemType;
      description: string;
      quantity: number;
      unitPrice: number;
      stockItemId?: string | null;
      preDeducted?: boolean;
    }>;
  },
  actor: Actor
) {
  assertCan(actor, "invoice:manage");

  const parsedDate = new Date(`${data.date}T00:00:00.000Z`);
  if (Number.isNaN(parsedDate.getTime())) throw new AppError("Invalid invoice date.", 400);

  return db.$transaction(async (tx) => {
    if (data.serviceRecordId) {
      const sr = await tx.serviceRecord.findUnique({ where: { id: data.serviceRecordId } });
      if (!sr) throw new AppError("Linked service record not found.", 404);
    }

    const shop = await tx.shopSettings.findUnique({ where: { id: 1 } });
    const shopSnapshot = {
      shopName: shop?.name ?? "AutoFix Shop",
      shopStreet: shop?.street ?? "",
      shopCity: shop?.city ?? "",
      shopPhone: shop?.phone ?? "",
    };
    const markupPct = Number(shop?.itemMarkupPct ?? 20);

    // Resolve lines inside the tx: verify stock links exist, sanitize values,
    // and default PART prices from stock + markup when the client sent 0.
    const resolvedItems = await Promise.all(
      data.items.map(async (item, idx) => {
        let unitPrice = sanitizeUnitPrice(item.unitPrice);
        if (item.stockItemId) {
          const stock = await tx.stockItem.findUnique({ where: { id: item.stockItemId } });
          if (!stock) throw new AppError(`Stock item for "${item.description}" was not found.`, 404);
          if (
            (item.type === InvoiceItemType.PART || item.type === InvoiceItemType.CONSUMABLE) &&
            unitPrice === 0
          ) {
            unitPrice = Math.round(Number(stock.price) * (1 + markupPct / 100) * 100) / 100;
          }
        }
        return {
          sortOrder: idx,
          type: item.type,
          description: item.description,
          quantity: sanitizeQuantity(item.quantity),
          unitPrice,
          preDeducted: item.preDeducted ?? false,
          stockItemId: item.stockItemId ?? null,
        };
      })
    );

    const totals = calculateInvoiceTotals(resolvedItems, data.discount, data.tax);
    const itemsData = resolvedItems.map((item, idx) => ({
      ...item,
      total: totals.itemTotals[idx],
    }));

    let invoice;

    if (data.id) {
      const existing = await tx.invoice.findUnique({ where: { id: data.id } });
      if (!existing) throw new AppError("Invoice not found.", 404);
      if (existing.status !== InvoiceStatus.DRAFT) {
        throw new AppError("Only DRAFT invoices can be edited.", 409);
      }

      await tx.invoiceItem.deleteMany({ where: { invoiceId: data.id } });

      invoice = await tx.invoice.update({
        where: { id: data.id },
        data: {
          ...shopSnapshot,
          date: parsedDate,
          serviceRecordId: data.serviceRecordId ?? null,
          customerName: data.customerName,
          customerAddress: data.customerAddress,
          customerContact: data.customerContact,
          vehiclePlate: data.vehiclePlate,
          vehicleBrand: data.vehicleBrand,
          vehicleType: data.vehicleType,
          vehicleColor: data.vehicleColor,
          notes: data.notes,
          subtotal: totals.subtotal,
          discount: totals.discount,
          tax: totals.tax,
          total: totals.total,
          items: { create: itemsData },
        },
        include: { items: { orderBy: { sortOrder: "asc" } } },
      });
    } else {
      const year = shopYear(parsedDate, shop?.timezone?.trim() || DEFAULT_TIMEZONE);
      const invoiceNumber = await nextInvoiceNumberTx(tx, year, shop?.invoicePrefix ?? "INV");

      invoice = await tx.invoice.create({
        data: {
          invoiceNumber,
          status: InvoiceStatus.DRAFT,
          date: parsedDate,
          serviceRecordId: data.serviceRecordId ?? null,
          ...shopSnapshot,
          customerName: data.customerName,
          customerAddress: data.customerAddress,
          customerContact: data.customerContact,
          vehiclePlate: data.vehiclePlate,
          vehicleBrand: data.vehicleBrand,
          vehicleType: data.vehicleType,
          vehicleColor: data.vehicleColor,
          notes: data.notes,
          subtotal: totals.subtotal,
          discount: totals.discount,
          tax: totals.tax,
          total: totals.total,
          createdById: actor.id,
          items: { create: itemsData },
        },
        include: { items: { orderBy: { sortOrder: "asc" } } },
      });
    }

    await logAudit(
      {
        userId: actor.id,
        ip: actor.ip,
        action: data.id ? "INVOICE_DRAFT_UPDATED" : "INVOICE_DRAFT_CREATED",
        entityType: "Invoice",
        entityId: invoice.id,
        metadata: { invoiceNumber: invoice.invoiceNumber, total: Number(invoice.total) },
      },
      tx
    );

    return invoice;
  });
}

export async function transitionInvoiceStatus(
  id: string,
  target: InvoiceStatus,
  actor: Actor
) {
  assertCan(actor, "invoice:manage");

  return db.$transaction(async (tx) => {
    const existing = await tx.invoice.findUnique({
      where: { id },
      include: { items: true },
    });
    if (!existing) throw new AppError("Invoice not found.", 404);

    if (!INVOICE_TRANSITIONS[existing.status].includes(target)) {
      throw new AppError(
        `Cannot transition invoice from ${existing.status} to ${target}.`,
        409
      );
    }

    const now = new Date();

    // Stock moves exactly once in the lifecycle: deduct on DRAFT->ISSUED,
    // restore on ISSUED->VOID. Lines copied from timeline entries
    // (preDeducted) were already deducted at use time and are skipped.
    if (target === InvoiceStatus.ISSUED) {
      for (const item of existing.items) {
        if (
          (item.type === InvoiceItemType.PART || item.type === InvoiceItemType.CONSUMABLE) &&
          item.stockItemId &&
          !item.preDeducted
        ) {
          await adjustStockQuantityTx(tx, {
            stockItemId: item.stockItemId,
            delta: -Number(item.quantity),
            type: StockMovementType.INVOICE_SALE,
            note: `Sold on invoice ${existing.invoiceNumber}`,
            refType: "Invoice",
            refId: existing.id,
            userId: actor.id,
          });
        }
      }
    }
    if (target === InvoiceStatus.VOID && existing.status === InvoiceStatus.ISSUED) {
      for (const item of existing.items) {
        if (
          (item.type === InvoiceItemType.PART || item.type === InvoiceItemType.CONSUMABLE) &&
          item.stockItemId &&
          !item.preDeducted
        ) {
          await adjustStockQuantityTx(tx, {
            stockItemId: item.stockItemId,
            delta: Number(item.quantity),
            type: StockMovementType.INVOICE_SALE,
            note: `Restored by voided invoice ${existing.invoiceNumber}`,
            refType: "Invoice",
            refId: existing.id,
            userId: actor.id,
          });
        }
      }
    }

    // Snapshot shop identity at issue time so later settings edits never
    // rewrite the letterhead of an already-issued invoice.
    const shop =
      target === InvoiceStatus.ISSUED
        ? await tx.shopSettings.findUnique({ where: { id: 1 } })
        : null;

    const updated = await tx.invoice.updateMany({
      where: { id, status: existing.status },
      data: {
        status: target,
        ...(target === InvoiceStatus.ISSUED ? { issuedAt: now } : {}),
        ...(target === InvoiceStatus.PAID ? { paidAt: now } : {}),
        ...(target === InvoiceStatus.VOID ? { voidedAt: now } : {}),
        ...(shop
          ? {
              shopName: shop.name,
              shopStreet: shop.street,
              shopCity: shop.city,
              shopPhone: shop.phone,
            }
          : {}),
      },
    });
    if (updated.count !== 1) {
      throw new AppError("Invoice was changed by someone else. Refresh and try again.", 409);
    }

    const result = await tx.invoice.findUniqueOrThrow({ where: { id } });
    await logAudit(
      {
        userId: actor.id,
        ip: actor.ip,
        action: `INVOICE_${target}`,
        entityType: "Invoice",
        entityId: id,
        metadata: { invoiceNumber: existing.invoiceNumber, from: existing.status, to: target },
      },
      tx
    );
    return result;
  });
}

export async function deleteDraftInvoice(id: string, actor: Actor) {
  assertCan(actor, "invoice:manage");

  await db.$transaction(async (tx) => {
    const existing = await tx.invoice.findUnique({ where: { id } });
    if (!existing) throw new AppError("Invoice not found.", 404);
    if (existing.status !== InvoiceStatus.DRAFT) {
      throw new AppError("Only DRAFT invoices can be deleted. Void issued invoices instead.", 409);
    }

    const deleted = await tx.invoice.deleteMany({
      where: { id, status: InvoiceStatus.DRAFT },
    });
    if (deleted.count !== 1) {
      throw new AppError("Invoice was changed by someone else. Refresh and try again.", 409);
    }

    await logAudit(
      {
        userId: actor.id,
        ip: actor.ip,
        action: "INVOICE_DRAFT_DELETED",
        entityType: "Invoice",
        entityId: id,
        metadata: { invoiceNumber: existing.invoiceNumber },
      },
      tx
    );
  });
}
