import { InvoiceStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { logAudit } from "@/lib/audit";
import { assertCan, type Actor } from "@/lib/auth";
import { normalizePlate } from "@/lib/format";
import { normalizePage, type PageParams } from "@/services/stock.service";

export interface CustomerListItem {
  id: string;
  name: string;
  contact: string;
  email: string;
  vehicleCount: number;
  recordCount: number;
  lastVisit: Date | null;
  totalSpend: number;
}

export async function listCustomers(
  search?: string,
  params?: PageParams
): Promise<{ items: CustomerListItem[]; total: number; page: number; pageSize: number }> {
  const q = search?.trim();
  const { page, pageSize, skip } = normalizePage(params, 25);
  const where = q
    ? {
        OR: [
          { name: { contains: q, mode: "insensitive" as const } },
          { contact: { contains: q, mode: "insensitive" as const } },
          { email: { contains: q, mode: "insensitive" as const } },
          { vehicles: { some: { plate: { contains: normalizePlate(q), mode: "insensitive" as const } } } },
        ],
      }
    : {};

  const [customers, total] = await Promise.all([
    db.customer.findMany({
      where,
      select: {
        id: true,
        name: true,
        contact: true,
        email: true,
        vehicles: {
          select: {
            serviceRecords: {
              select: {
                createdAt: true,
                invoices: { where: { status: InvoiceStatus.PAID }, select: { total: true } },
              },
            },
          },
        },
      },
      orderBy: { name: "asc" },
      skip,
      take: pageSize,
    }),
    db.customer.count({ where }),
  ]);

  const items: CustomerListItem[] = customers.map((c) => {
    const records = c.vehicles.flatMap((v) => v.serviceRecords);
    const lastVisit = records.reduce<Date | null>(
      (max, r) => (max && max > r.createdAt ? max : r.createdAt),
      null
    );
    const totalSpend = records.reduce(
      (sum, r) => sum + r.invoices.reduce((s, inv) => s + Number(inv.total), 0),
      0
    );
    return {
      id: c.id,
      name: c.name,
      contact: c.contact,
      email: c.email,
      vehicleCount: c.vehicles.length,
      recordCount: records.length,
      lastVisit,
      totalSpend: Math.round(totalSpend * 100) / 100,
    };
  });

  return { items, total, page, pageSize };
}

export async function getCustomer(id: string) {
  const customer = await db.customer.findUnique({
    where: { id },
    include: {
      vehicles: {
        include: {
          serviceRecords: {
            select: {
              id: true,
              status: true,
              concern: true,
              createdAt: true,
              invoices: {
                select: { id: true, invoiceNumber: true, status: true, total: true, date: true, paidAt: true },
                orderBy: { createdAt: "desc" },
              },
            },
            orderBy: { createdAt: "desc" },
          },
        },
        orderBy: { createdAt: "asc" },
      },
    },
  });
  if (!customer) return null;

  const records = customer.vehicles.flatMap((v) =>
    v.serviceRecords.map((r) => ({ ...r, plate: v.plate }))
  );
  const invoices = records.flatMap((r) => r.invoices);
  const totalSpend = invoices
    .filter((i) => i.status === InvoiceStatus.PAID)
    .reduce((sum, i) => sum + Number(i.total), 0);
  const outstanding = invoices
    .filter((i) => i.status === InvoiceStatus.ISSUED)
    .reduce((sum, i) => sum + Number(i.total), 0);
  const lastVisit = records.reduce<Date | null>(
    (max, r) => (max && max > r.createdAt ? max : r.createdAt),
    null
  );

  return {
    ...customer,
    records,
    invoices,
    totalSpend: Math.round(totalSpend * 100) / 100,
    outstanding: Math.round(outstanding * 100) / 100,
    lastVisit,
  };
}

export async function updateCustomer(
  id: string,
  data: { name: string; address: string; contact: string; email: string; notes: string },
  actor: Actor
) {
  assertCan(actor, "record:details");

  return db.$transaction(async (tx) => {
    const existing = await tx.customer.findUnique({ where: { id } });
    if (!existing) throw new AppError("Customer not found.", 404);

    // Owner data is stored uppercase, matching service records.
    const updated = await tx.customer.update({
      where: { id },
      data: {
        name: data.name.trim().toUpperCase(),
        address: data.address.trim().toUpperCase(),
        contact: data.contact,
        email: data.email,
        notes: data.notes,
      },
    });
    await logAudit(
      {
        userId: actor.id,
        ip: actor.ip,
        action: "CUSTOMER_UPDATED",
        entityType: "Customer",
        entityId: id,
        metadata: {
          name: { from: existing.name, to: updated.name },
          contact: { from: existing.contact, to: updated.contact },
          email: { from: existing.email, to: updated.email },
        },
      },
      tx
    );
    return updated;
  });
}

export async function deleteCustomer(id: string, actor: Actor) {
  assertCan(actor, "record:delete");

  await db.$transaction(async (tx) => {
    const customer = await tx.customer.findUnique({
      where: { id },
      include: {
        vehicles: { select: { id: true, _count: { select: { serviceRecords: true } } } },
      },
    });
    if (!customer) throw new AppError("Customer not found.", 404);

    const historyCount = customer.vehicles.reduce((sum, v) => sum + v._count.serviceRecords, 0);
    if (historyCount > 0) {
      throw new AppError(
        "This customer has service history (records/invoices). Remove those first.",
        400
      );
    }

    // No history: vehicles registered without any service records can go too.
    await tx.vehicle.deleteMany({ where: { customerId: id } });
    await tx.customer.delete({ where: { id } });
    await logAudit(
      {
        userId: actor.id,
        ip: actor.ip,
        action: "CUSTOMER_DELETED",
        entityType: "Customer",
        entityId: id,
        metadata: { name: customer.name },
      },
      tx
    );
  });
}

/** Light id/name list for pickers (e.g. the merge target select). */
export async function listCustomerOptions(excludeId?: string) {
  return db.customer.findMany({
    where: excludeId ? { id: { not: excludeId } } : {},
    select: { id: true, name: true },
    orderBy: { name: "asc" },
    take: 500,
  });
}

/**
 * Merge duplicate customers: all vehicles of the source move to the target,
 * then the (now childless) source row is deleted.
 */
export async function mergeCustomers(sourceId: string, targetId: string, actor: Actor) {
  assertCan(actor, "record:delete");
  if (sourceId === targetId) throw new AppError("Pick two different customers.", 400);

  await db.$transaction(async (tx) => {
    const [source, target] = await Promise.all([
      tx.customer.findUnique({
        where: { id: sourceId },
        include: { _count: { select: { vehicles: true } } },
      }),
      tx.customer.findUnique({ where: { id: targetId } }),
    ]);
    if (!source || !target) throw new AppError("Customer not found.", 404);

    await tx.vehicle.updateMany({
      where: { customerId: sourceId },
      data: { customerId: targetId },
    });
    await tx.customer.delete({ where: { id: sourceId } });

    await logAudit(
      {
        userId: actor.id,
        ip: actor.ip,
        action: "CUSTOMER_MERGED",
        entityType: "Customer",
        entityId: targetId,
        metadata: {
          sourceId,
          sourceName: source.name,
          targetName: target.name,
          movedVehicles: source._count.vehicles,
        },
      },
      tx
    );
  });
}