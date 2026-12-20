import { Prisma, ServiceStatus, StockMovementType, TimelineEntryType } from "@prisma/client";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { isValidPlate, normalizePlate } from "@/lib/format";
import { logAudit } from "@/lib/audit";
import { assertCan, type Actor } from "@/lib/auth";
import { adjustStockQuantityTx, normalizePage, type PageParams, type PagedResult } from "@/services/stock.service";

/** Legal service-record status transitions (PU is terminal). */
export const SERVICE_TRANSITIONS: Record<ServiceStatus, ServiceStatus[]> = {
  [ServiceStatus.OQ]: [ServiceStatus.IP],
  [ServiceStatus.IP]: [ServiceStatus.DN, ServiceStatus.OQ],
  [ServiceStatus.DN]: [ServiceStatus.PU, ServiceStatus.IP],
  [ServiceStatus.PU]: [],
};

export function assertServiceTransition(from: ServiceStatus, to: ServiceStatus): void {
  if (from === to) return;
  if (!SERVICE_TRANSITIONS[from].includes(to)) {
    throw new AppError(`Cannot move a service record from ${from} to ${to}.`, 409);
  }
}

type ServiceRecordWithRelations = Prisma.ServiceRecordGetPayload<{
  include: {
    vehicle: { include: { customer: true } };
    _count: { select: { timeline: true; invoices: true } };
  };
}>;

export async function listServiceRecords(
  status?: ServiceStatus,
  search?: string,
  params?: PageParams
): Promise<PagedResult<ServiceRecordWithRelations>> {
  const q = search?.trim();
  const { page, pageSize, skip } = normalizePage(params, 25);
  const where = {
    ...(status ? { status } : {}),
    ...(q
      ? {
          OR: [
            { vehicle: { plate: { contains: normalizePlate(q), mode: "insensitive" as const } } },
            { vehicle: { brand: { contains: q, mode: "insensitive" as const } } },
            { vehicle: { customer: { name: { contains: q, mode: "insensitive" as const } } } },
            { concern: { contains: q, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };

  const [items, total] = await Promise.all([
    db.serviceRecord.findMany({
      where,
      include: {
        vehicle: { include: { customer: true } },
        _count: { select: { timeline: true, invoices: true } },
      },
      orderBy: { createdAt: "desc" },
      skip,
      take: pageSize,
    }),
    db.serviceRecord.count({ where }),
  ]);

  return { items, total, page, pageSize };
}

/** Customer/vehicle options for the New Record form's autocomplete. */
export async function listLookupOptions() {
  const [customers, vehicles] = await Promise.all([
    db.customer.findMany({
      select: { id: true, name: true, contact: true, address: true },
      orderBy: { name: "asc" },
      take: 1000,
    }),
    db.vehicle.findMany({
      select: {
        plate: true,
        brand: true,
        type: true,
        color: true,
        customer: { select: { name: true, contact: true, address: true } },
      },
      orderBy: { plate: "asc" },
      take: 1000,
    }),
  ]);
  return {
    customers,
    vehicles: vehicles.map((v) => ({
      plate: v.plate,
      brand: v.brand,
      type: v.type,
      color: v.color,
      ownerName: v.customer.name,
      ownerContact: v.customer.contact,
      ownerAddress: v.customer.address,
    })),
  };
}

/** Counts of service records per status, for the vehicles overview. */
export async function getServiceStatusCounts(): Promise<Record<ServiceStatus, number>> {
  const grouped = await db.serviceRecord.groupBy({
    by: ["status"],
    _count: { _all: true },
  });
  const counts = Object.fromEntries(
    Object.values(ServiceStatus).map((s) => [s, 0])
  ) as Record<ServiceStatus, number>;
  for (const group of grouped) counts[group.status] = group._count._all;
  return counts;
}

export async function getServiceRecord(id: string) {
  return db.serviceRecord.findUnique({
    where: { id },
    include: {
      vehicle: { include: { customer: true } },
      timeline: {
        include: { stockItem: { select: { id: true, name: true, quantity: true, kind: true, unit: true } } },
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
    odometer?: number;
  },
  actor: Actor
) {
  assertCan(actor, "record:create");
  const plate = normalizePlate(data.plate);
  if (!isValidPlate(plate)) {
    throw new AppError(
      "Plate must start and end with letters and contain numbers (e.g. AB-1234-CD).",
      400
    );
  }
  const ownerName = data.ownerName.trim().toUpperCase();
  const ownerAddress = data.ownerAddress.trim().toUpperCase();
  const brand = data.brand.trim().toUpperCase();
  const type = data.type.trim().toUpperCase();
  const color = data.color.trim().toUpperCase();

  const attempt = () =>
    db.$transaction(async (tx) => {
      const existingVehicle = await tx.vehicle.findUnique({
        where: { plate },
        include: { customer: true },
      });

      let vehicleId: string;
      if (existingVehicle) {
        // Only overwrite with non-empty values: re-registering a plate
        // must never blank out known customer/vehicle details.
        await tx.customer.update({
          where: { id: existingVehicle.customerId },
          data: {
            ...(ownerName ? { name: ownerName } : {}),
            ...(ownerAddress ? { address: ownerAddress } : {}),
            ...(data.ownerContact.trim() ? { contact: data.ownerContact } : {}),
          },
        });
        await tx.vehicle.update({
          where: { id: existingVehicle.id },
          data: {
            ...(brand ? { brand } : {}),
            ...(type ? { type } : {}),
            ...(color ? { color } : {}),
          },
        });
        vehicleId = existingVehicle.id;
      } else {
        // Reuse an existing customer instead of creating a duplicate:
        // same contact number (case-insensitive) wins, then an exact name.
        const contact = data.ownerContact.trim();
        const existingCustomer = contact
          ? await tx.customer.findFirst({
              where: { contact: { equals: contact, mode: "insensitive" } },
            })
          : null;
        const customerMatch =
          existingCustomer ??
          (ownerName ? await tx.customer.findFirst({ where: { name: ownerName } }) : null);

        const customer = customerMatch
          ? await tx.customer.update({
              where: { id: customerMatch.id },
              data: {
                ...(ownerName ? { name: ownerName } : {}),
                ...(ownerAddress ? { address: ownerAddress } : {}),
                ...(contact ? { contact } : {}),
              },
            })
          : await tx.customer.create({
              data: {
                name: ownerName,
                address: ownerAddress,
                contact: data.ownerContact,
              },
            });
        const vehicle = await tx.vehicle.create({
          data: {
            plate,
            brand,
            type,
            color,
            customerId: customer.id,
          },
        });
        vehicleId = vehicle.id;
      }

      const record = await tx.serviceRecord.create({
        data: {
          vehicleId,
          status: data.status,
          concern: data.concern,
          findings: data.findings,
          handled: data.handled,
          odometer: data.odometer ?? null,
        },
        include: { vehicle: { include: { customer: true } } },
      });

      await logAudit(
        {
          userId: actor.id,
          ip: actor.ip,
          action: "SERVICE_RECORD_CREATED",
          entityType: "ServiceRecord",
          entityId: record.id,
          metadata: { plate, status: record.status },
        },
        tx
      );
      return record;
    });

  try {
    return await attempt();
  } catch (err) {
    // Concurrent registration of the same plate can race the unique constraint;
    // retry once so the second attempt finds and reuses the winning vehicle.
    if (err instanceof Error && "code" in err && (err as { code?: unknown }).code === "P2002") {
      return attempt();
    }
    throw err;
  }
}

export async function updateServiceRecord(
  id: string,
  data: {
    status: ServiceStatus;
    concern: string;
    findings: string;
    handled: string;
  },
  actor: Actor
) {
  assertCan(actor, "record:workflow");
  return db.$transaction(async (tx) => {
    const existing = await tx.serviceRecord.findUnique({ where: { id } });
    if (!existing) throw new AppError("Service record not found.", 404);
    assertServiceTransition(existing.status, data.status);

    const updated = await tx.serviceRecord.updateMany({
      where: { id, status: existing.status },
      data: {
        status: data.status,
        concern: data.concern,
        findings: data.findings,
        handled: data.handled,
      },
    });
    if (updated.count !== 1) {
      throw new AppError("Service record was changed by someone else. Refresh and try again.", 409);
    }

    const result = await tx.serviceRecord.findUniqueOrThrow({ where: { id } });
    await logAudit(
      {
        userId: actor.id,
        ip: actor.ip,
        action: "SERVICE_RECORD_UPDATED",
        entityType: "ServiceRecord",
        entityId: id,
        metadata: { fromStatus: existing.status, toStatus: result.status },
      },
      tx
    );
    return result;
  });
}

export async function updateServiceRecordDetails(
  id: string,
  data: {
    ownerName: string;
    ownerAddress: string;
    ownerContact: string;
    brand: string;
    type: string;
    color: string;
  },
  actor: Actor
) {
  assertCan(actor, "record:details");
  return db.$transaction(async (tx) => {
    const existing = await tx.serviceRecord.findUnique({
      where: { id },
      include: { vehicle: { include: { customer: true } } },
    });
    if (!existing) throw new AppError("Service record not found.", 404);

    await tx.customer.update({
      where: { id: existing.vehicle.customer.id },
      data: {
        name: data.ownerName.trim().toUpperCase(),
        address: data.ownerAddress.trim().toUpperCase(),
        contact: data.ownerContact,
      },
    });
    await tx.vehicle.update({
      where: { id: existing.vehicle.id },
      data: {
        brand: data.brand.trim().toUpperCase(),
        type: data.type.trim().toUpperCase(),
        color: data.color.trim().toUpperCase(),
      },
    });

    await logAudit(
      {
        userId: actor.id,
        ip: actor.ip,
        action: "SERVICE_RECORD_DETAILS_UPDATED",
        entityType: "ServiceRecord",
        entityId: id,
        metadata: {
          ownerName: { from: existing.vehicle.customer.name, to: data.ownerName },
          ownerContact: { from: existing.vehicle.customer.contact, to: data.ownerContact },
          ownerAddress: { from: existing.vehicle.customer.address, to: data.ownerAddress },
          brand: { from: existing.vehicle.brand, to: data.brand },
          type: { from: existing.vehicle.type, to: data.type },
          color: { from: existing.vehicle.color, to: data.color },
        },
      },
      tx
    );
    return tx.serviceRecord.findUniqueOrThrow({ where: { id } });
  });
}
export async function bulkUpdateServiceStatus(
  ids: string[],
  status: ServiceStatus,
  actor: Actor
) {
  assertCan(actor, "record:bulk-status");

  return db.$transaction(async (tx) => {
    const records = await tx.serviceRecord.findMany({
      where: { id: { in: ids } },
      select: { id: true, status: true },
    });
    if (records.length !== ids.length) {
      throw new AppError("One or more selected service records no longer exist.", 404);
    }
    for (const record of records) {
      assertServiceTransition(record.status, status);
    }

    const result = await tx.serviceRecord.updateMany({
      where: { id: { in: ids } },
      data: { status },
    });
    await logAudit(
      {
        userId: actor.id,
        ip: actor.ip,
        action: "SERVICE_BULK_STATUS_UPDATED",
        entityType: "ServiceRecord",
        metadata: { ids, status, count: result.count },
      },
      tx
    );
    return result.count;
  });
}

export async function deleteServiceRecord(id: string, actor: Actor) {
  assertCan(actor, "record:delete");

  await db.$transaction(async (tx) => {
    const record = await tx.serviceRecord.findUnique({
      where: { id },
      include: {
        timeline: {
          where: { type: { in: [TimelineEntryType.PART, TimelineEntryType.CONSUMABLE, TimelineEntryType.OIL] } },
          select: { stockItemId: true, quantity: true },
        },
      },
    });
    if (!record) throw new AppError("Service record not found.", 404);

    // Restore parts/consumables used by this record before the cascade deletes them.
    for (const entry of record.timeline) {
      if (entry.stockItemId && Number(entry.quantity) > 0) {
        await adjustStockQuantityTx(tx, {
          stockItemId: entry.stockItemId,
          delta: Number(entry.quantity),
          type: StockMovementType.MANUAL_ADJUST,
          note: `Restored from deleted service record ${id}`,
          refType: "ServiceRecord",
          refId: id,
          userId: actor.id,
        });
      }
    }

    await tx.serviceRecord.delete({ where: { id } });
    await logAudit(
      {
        userId: actor.id,
        ip: actor.ip,
        action: "SERVICE_RECORD_DELETED",
        entityType: "ServiceRecord",
        entityId: id,
      },
      tx
    );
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
  actor: Actor
) {
  assertCan(actor, "timeline:write");
  if (data.type === TimelineEntryType.PART && data.stockItemId && !Number.isInteger(data.quantity)) {
    throw new AppError("Part quantity must be a whole number.", 400);
  }
  if (data.type === TimelineEntryType.CONSUMABLE && data.stockItemId && !(data.quantity > 0)) {
    throw new AppError("Consumable quantity must be greater than 0.", 400);
  }
  if (data.type === TimelineEntryType.OIL && data.stockItemId && !(data.quantity > 0)) {
    throw new AppError("Oil quantity must be greater than 0.", 400);
  }
  if (data.type !== TimelineEntryType.OTHER && data.type !== TimelineEntryType.SERVICE && !(data.unitPrice > 0)) {
    throw new AppError("Only 'Other' entries may have a 0 price.", 400);
  }

  return db.$transaction(async (tx) => {
    const sr = await tx.serviceRecord.findUnique({ where: { id: data.serviceRecordId } });
    if (!sr) throw new AppError("Service record not found.", 404);
    if (sr.status === ServiceStatus.DN || sr.status === ServiceStatus.PU) {
      throw new AppError(
        "This record is already done/picked up. Move it back to In Progress before adding entries.",
        400
      );
    }

    let unitPrice = data.unitPrice;
    let description = data.description;

    if (
      (data.type === TimelineEntryType.PART || data.type === TimelineEntryType.CONSUMABLE || data.type === TimelineEntryType.OIL) &&
      data.stockItemId
    ) {
      const stock = await adjustStockQuantityTx(tx, {
        stockItemId: data.stockItemId,
        delta: -data.quantity,
        type: StockMovementType.SERVICE_USE,
        note: `Used in service record ${data.serviceRecordId}`,
        refType: "ServiceRecord",
        refId: data.serviceRecordId,
        userId: actor.id,
      });
      if (!unitPrice) unitPrice = Number(stock.price);
      if (!description.trim()) description = stock.name;
    }

    if (data.type === TimelineEntryType.SERVICE && !unitPrice && data.minutes) {
      const shop = await tx.shopSettings.findUnique({ where: { id: 1 } });
      const rate = Number(shop?.laborCostPerMin ?? 0);
      if (rate > 0) {
        unitPrice = Math.round(data.minutes * rate * 100) / 100;
      }
    }

    const entry = await tx.timelineEntry.create({
      data: {
        serviceRecordId: data.serviceRecordId,
        type: data.type,
        description,
        minutes: data.type === TimelineEntryType.SERVICE && data.minutes ? data.minutes : null,
        stockItemId:
          data.type === TimelineEntryType.PART || data.type === TimelineEntryType.CONSUMABLE || data.type === TimelineEntryType.OIL
            ? data.stockItemId ?? null
            : null,
        quantity:
          data.type === TimelineEntryType.SERVICE || data.type === TimelineEntryType.OTHER
            ? 1
            : data.quantity,
        unitPrice,
      },
    });

    await logAudit(
      {
        userId: actor.id,
        ip: actor.ip,
        action: "TIMELINE_ENTRY_ADDED",
        entityType: "TimelineEntry",
        entityId: entry.id,
        metadata: { serviceRecordId: data.serviceRecordId, type: data.type, quantity: entry.quantity },
      },
      tx
    );
    return entry;
  });
}

export async function deleteTimelineEntry(entryId: string, actor: Actor) {
  assertCan(actor, "timeline:write");
  await db.$transaction(async (tx) => {
    const entry = await tx.timelineEntry.findUnique({ where: { id: entryId } });
    if (!entry) throw new AppError("Timeline entry not found.", 404);

    if (
      (entry.type === TimelineEntryType.PART || entry.type === TimelineEntryType.CONSUMABLE || entry.type === TimelineEntryType.OIL) &&
      entry.stockItemId &&
      Number(entry.quantity) > 0
    ) {
      await adjustStockQuantityTx(tx, {
        stockItemId: entry.stockItemId,
        delta: Number(entry.quantity),
        type: StockMovementType.MANUAL_ADJUST,
        note: `Restored from deleted timeline entry ${entry.id}`,
        refType: "ServiceRecord",
        refId: entry.serviceRecordId,
        userId: actor.id,
      });
    }

    await tx.timelineEntry.delete({ where: { id: entryId } });
    await logAudit(
      {
        userId: actor.id,
        ip: actor.ip,
        action: "TIMELINE_ENTRY_DELETED",
        entityType: "TimelineEntry",
        entityId: entryId,
      },
      tx
    );
  });
}
