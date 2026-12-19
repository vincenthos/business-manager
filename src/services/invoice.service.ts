import { InvoiceItemType, InvoiceStatus, Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { logAudit } from "@/lib/audit";

export interface InvoiceItemCalculationInput {
  quantity: number;
  unitPrice: number;
}

export interface InvoiceTotals {
  itemTotals: number[];
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
}

/** Pure server-side totals calculator (never trust client-submitted totals). */
export function calculateInvoiceTotals(
  items: InvoiceItemCalculationInput[],
  discount = 0,
  tax = 0
): InvoiceTotals {
  const itemTotals = items.map((item) => {
    const qty = Math.max(1, Math.trunc(item.quantity));
    const price = Math.max(0, Number(item.unitPrice));
    return Math.round(qty * price * 100) / 100;
  });
  const subtotal = Math.round(itemTotals.reduce((acc, v) => acc + v, 0) * 100) / 100;
  const safeDiscount = Math.max(0, Math.min(subtotal, Number(discount) || 0));
  const safeTax = Math.max(0, Number(tax) || 0);
  const total = Math.round((subtotal - safeDiscount + safeTax) * 100) / 100;

  return {
    itemTotals,
    subtotal,
    discount: safeDiscount,
    tax: safeTax,
    total,
  };
}

export function formatInvoiceNumber(prefix: string, year: number, sequenceNo: number): string {
  const cleanPrefix = prefix.trim().toUpperCase() || "INV";
  return `${cleanPrefix}-${year}-${String(sequenceNo).padStart(4, "0")}`;
}

async function nextInvoiceNumberTx(tx: Prisma.TransactionClient, year: number, prefix: string) {
  const seq = await tx.invoiceSequence.upsert({
    where: { year },
    update: { lastNo: { increment: 1 } },
    create: { year, lastNo: 1 },
  });
  return formatInvoiceNumber(prefix, year, seq.lastNo);
}

export async function listInvoices(status?: InvoiceStatus) {
  return db.invoice.findMany({
    where: status ? { status } : undefined,
    include: { _count: { select: { items: true } } },
    orderBy: { createdAt: "desc" },
  });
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
    }>;
  },
  userId: string
) {
  const parsedDate = new Date(data.date);
  if (Number.isNaN(parsedDate.getTime())) throw new AppError("Invalid invoice date.", 400);

  const totals = calculateInvoiceTotals(data.items, data.discount, data.tax);

  const invoice = await db.$transaction(async (tx) => {
    const shop = await tx.shopSettings.findUnique({ where: { id: 1 } });
    const shopSnapshot = {
      shopName: shop?.name ?? "AutoFix Shop",
      shopStreet: shop?.street ?? "",
      shopCity: shop?.city ?? "",
      shopPhone: shop?.phone ?? "",
    };

    const itemsData = data.items.map((item, idx) => ({
      sortOrder: idx,
      type: item.type,
      description: item.description,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      total: totals.itemTotals[idx],
      stockItemId: item.stockItemId ?? null,
    }));

    if (data.id) {
      const existing = await tx.invoice.findUnique({ where: { id: data.id } });
      if (!existing) throw new AppError("Invoice not found.", 404);
      if (existing.status !== InvoiceStatus.DRAFT) {
        throw new AppError("Only DRAFT invoices can be edited.", 409);
      }

      await tx.invoiceItem.deleteMany({ where: { invoiceId: data.id } });

      return tx.invoice.update({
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
    }

    const invoiceNumber = await nextInvoiceNumberTx(
      tx,
      parsedDate.getFullYear(),
      shop?.invoicePrefix ?? "INV"
    );

    return tx.invoice.create({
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
        createdById: userId,
        items: { create: itemsData },
      },
      include: { items: { orderBy: { sortOrder: "asc" } } },
    });
  });

  await logAudit({
    userId,
    action: data.id ? "INVOICE_DRAFT_UPDATED" : "INVOICE_DRAFT_CREATED",
    entityType: "Invoice",
    entityId: invoice.id,
    metadata: { invoiceNumber: invoice.invoiceNumber, total: Number(invoice.total) },
  });

  return invoice;
}

export async function transitionInvoiceStatus(
  id: string,
  target: InvoiceStatus,
  userId: string
) {
  const existing = await db.invoice.findUnique({ where: { id } });
  if (!existing) throw new AppError("Invoice not found.", 404);

  const allowed: Record<InvoiceStatus, InvoiceStatus[]> = {
    [InvoiceStatus.DRAFT]: [InvoiceStatus.ISSUED, InvoiceStatus.VOID],
    [InvoiceStatus.ISSUED]: [InvoiceStatus.PAID, InvoiceStatus.VOID],
    [InvoiceStatus.PAID]: [InvoiceStatus.VOID],
    [InvoiceStatus.VOID]: [],
  };

  if (!allowed[existing.status].includes(target)) {
    throw new AppError(
      `Cannot transition invoice from ${existing.status} to ${target}.`,
      409
    );
  }

  const now = new Date();
  const updated = await db.invoice.update({
    where: { id },
    data: {
      status: target,
      ...(target === InvoiceStatus.ISSUED ? { issuedAt: now } : {}),
      ...(target === InvoiceStatus.PAID ? { paidAt: now } : {}),
      ...(target === InvoiceStatus.VOID ? { voidedAt: now } : {}),
    },
  });

  await logAudit({
    userId,
    action: `INVOICE_${target}`,
    entityType: "Invoice",
    entityId: id,
    metadata: { invoiceNumber: existing.invoiceNumber, from: existing.status, to: target },
  });

  return updated;
}

export async function deleteDraftInvoice(id: string, userId: string) {
  const existing = await db.invoice.findUnique({ where: { id } });
  if (!existing) throw new AppError("Invoice not found.", 404);
  if (existing.status !== InvoiceStatus.DRAFT) {
    throw new AppError("Only DRAFT invoices can be deleted. Void issued/paid invoices instead.", 409);
  }
  await db.invoice.delete({ where: { id } });
  await logAudit({
    userId,
    action: "INVOICE_DRAFT_DELETED",
    entityType: "Invoice",
    entityId: id,
    metadata: { invoiceNumber: existing.invoiceNumber },
  });
}
