import { ServiceStatus, StockMovementType, TimelineEntryType } from "@prisma/client";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { normalizePlate } from "@/lib/format";
import { logAudit } from "@/lib/audit";
import { adjustStockQuantityTx } from "@/services/stock.service";

export async function listServiceRecords(status?: ServiceStatus, search?: string) {
  const q = search?.trim();
  return db.serviceRecord.findMany({
    where: {
      ...(status ? { status } : {}),
      ...(q
        ? {
            OR: [
              { vehicle: { plate: { contains: q, mode: "insensitive" } } },
              { vehicle: { brand: { contains: q, mode: "insensitive" } } },
              { vehicle: { customer: { name: { contains: q, mode: "insensitive" } } } },
              { concern: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    include: {
      vehicle: { include: { customer: true } },
      _count: { select: { timeline: true, invoices: true } },
    },
    orderBy: { createdAt: "desc" },
  });
}

export async function getServiceRecord(id: string) {
  return db.serviceRecord.findUnique({
    where: { id },
    include: {
      vehicle: { include: { customer: true } },
      timeline: {
        include: { stockItem: { select: { id: true, name: true, quantity: true } } },
        orderBy: { createdAt: "asc" },
      },
      invoices: {
        select: { id: true, invoiceNumber: true, status: true, total: true, date: true },
        orderBy: { createdAt: "desc" },
      },
    },
  });
}

export async function createServiceRecord(
  data: {
    ownerName: string;
    ownerAddress: string;
    ownerContact: string;
    plate: string;
    brand: string;
    type: string;
    color: string;
    status: ServiceStatus;
    concern: string;
    findings: string;
    handled: string;
  },
  userId: string
) {
  const plate = normalizePlate(data.plate);

  const record = await db.$transaction(async (tx) => {
    const existingVehicle = await tx.vehicle.findUnique({
      where: { plate },
      include: { customer: true },
    });

    let vehicleId: string;
    if (existingVehicle) {
      await tx.customer.update({
        where: { id: existingVehicle.customerId },
        data: {
          name: data.ownerName,
          address: data.ownerAddress,
          contact: data.ownerContact,
        },
      });
      await tx.vehicle.update({
        where: { id: existingVehicle.id },
        data: { brand: data.brand, type: data.type, color: data.color },
      });
      vehicleId = existingVehicle.id;
    } else {
      const customer = await tx.customer.create({
        data: {
          name: data.ownerName,
          address: data.ownerAddress,
          contact: data.ownerContact,
        },
      });
      const vehicle = await tx.vehicle.create({
        data: {
          plate,
          brand: data.brand,
          type: data.type,
          color: data.color,
          customerId: customer.id,
        },
      });
      vehicleId = vehicle.id;
    }

    return tx.serviceRecord.create({
      data: {
        vehicleId,
        status: data.status,
        concern: data.concern,
        findings: data.findings,
        handled: data.handled,
      },
      include: { vehicle: { include: { customer: true } } },
    });
  });

  await logAudit({
    userId,
    action: "SERVICE_RECORD_CREATED",
    entityType: "ServiceRecord",
    entityId: record.id,
    metadata: { plate, status: record.status },
  });

  return record;
}

export async function updateServiceRecord(
  id: string,
  data: {
    status: ServiceStatus;
    concern: string;
    findings: string;
    handled: string;
  },
  userId: string
) {
  const existing = await db.serviceRecord.findUnique({ where: { id } });
  if (!existing) throw new AppError("Service record not found.", 404);

  const updated = await db.serviceRecord.update({
    where: { id },
    data: {
      status: data.status,
      concern: data.concern,
      findings: data.findings,
      handled: data.handled,
    },
  });

  await logAudit({
    userId,
    action: "SERVICE_RECORD_UPDATED",
    entityType: "ServiceRecord",
    entityId: id,
    metadata: { fromStatus: existing.status, toStatus: updated.status },
  });

  return updated;
}

export async function bulkUpdateServiceStatus(
  ids: string[],
  status: ServiceStatus,
  userId: string
) {
  const result = await db.serviceRecord.updateMany({
    where: { id: { in: ids } },
    data: { status },
  });
  await logAudit({
    userId,
    action: "SERVICE_BULK_STATUS_UPDATED",
    entityType: "ServiceRecord",
    metadata: { ids, status, count: result.count },
  });
  return result.count;
}

export async function deleteServiceRecord(id: string, userId: string) {
  await db.serviceRecord.delete({ where: { id } });
  await logAudit({
    userId,
    action: "SERVICE_RECORD_DELETED",
    entityType: "ServiceRecord",
    entityId: id,
  });
}

export async function addTimelineEntry(
  data: {
    serviceRecordId: string;
    type: TimelineEntryType;
    description: string;
    minutes?: number;
    stockItemId?: string | null;
    quantity: number;
    unitPrice: number;
  },
  userId: string
) {
  const entry = await db.$transaction(async (tx) => {
    const sr = await tx.serviceRecord.findUnique({ where: { id: data.serviceRecordId } });
    if (!sr) throw new AppError("Service record not found.", 404);

    let unitPrice = data.unitPrice;
    let description = data.description;

    if (data.type === TimelineEntryType.PART && data.stockItemId) {
      const stock = await adjustStockQuantityTx(tx, {
        stockItemId: data.stockItemId,
        delta: -data.quantity,
        type: StockMovementType.SERVICE_USE,
        note: `Used in service record ${data.serviceRecordId}`,
        refType: "ServiceRecord",
        refId: data.serviceRecordId,
        userId,
      });
      if (!unitPrice) unitPrice = Number(stock.price);
      if (!description.trim()) description = stock.name;
    }

    return tx.timelineEntry.create({
      data: {
        serviceRecordId: data.serviceRecordId,
        type: data.type,
        description,
        minutes: data.type === TimelineEntryType.LABOR ? data.minutes ?? 0 : null,
        stockItemId: data.type === TimelineEntryType.PART ? data.stockItemId ?? null : null,
        quantity: data.quantity,
        unitPrice,
      },
    });
  });

  await logAudit({
    userId,
    action: "TIMELINE_ENTRY_ADDED",
    entityType: "TimelineEntry",
    entityId: entry.id,
    metadata: { serviceRecordId: data.serviceRecordId, type: data.type, quantity: data.quantity },
  });

  return entry;
}

export async function deleteTimelineEntry(entryId: string, userId: string) {
  await db.$transaction(async (tx) => {
    const entry = await tx.timelineEntry.findUnique({ where: { id: entryId } });
    if (!entry) throw new AppError("Timeline entry not found.", 404);

    if (entry.type === TimelineEntryType.PART && entry.stockItemId && entry.quantity > 0) {
      await adjustStockQuantityTx(tx, {
        stockItemId: entry.stockItemId,
        delta: entry.quantity,
        type: StockMovementType.MANUAL_ADJUST,
        note: `Restored from deleted timeline entry ${entry.id}`,
        refType: "ServiceRecord",
        refId: entry.serviceRecordId,
        userId,
      });
    }

    await tx.timelineEntry.delete({ where: { id: entryId } });
  });

  await logAudit({
    userId,
    action: "TIMELINE_ENTRY_DELETED",
    entityType: "TimelineEntry",
    entityId: entryId,
  });
}
