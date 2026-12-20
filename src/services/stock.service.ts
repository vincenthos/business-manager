import { Prisma, StockItem, StockKind, StockMovementType, StockQuality } from "@prisma/client";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { logAudit } from "@/lib/audit";
import { assertCan, type Actor } from "@/lib/auth";

/** Trim, drop empties and de-duplicate (case-insensitive) comma separated tags. */
export function normalizeTags(tags: string): string {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of tags.split(",")) {
    const tag = raw.trim();
    if (!tag || seen.has(tag.toLowerCase())) continue;
    seen.add(tag.toLowerCase());
    out.push(tag);
  }
  return out.join(", ");
}

export interface PageParams {
  page?: number;
  pageSize?: number;
  kind?: StockKind;
}

export interface PagedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export function normalizePage(params?: PageParams, defaultPageSize = 50) {
  const page = Math.max(1, Math.trunc(params?.page ?? 1) || 1);
  const pageSize = Math.min(200, Math.max(1, Math.trunc(params?.pageSize ?? defaultPageSize) || defaultPageSize));
  return { page, pageSize, skip: (page - 1) * pageSize };
}

export async function listStockItems(
  search?: string,
  params?: PageParams
): Promise<PagedResult<StockItem>> {
  const q = search?.trim();
  const { page, pageSize, skip } = normalizePage(params, 50);
  const kindWhere = params?.kind ? { kind: params.kind } : {};
  // Every word of the query must match the name, a tag (e.g. "Toyota" or
  // "Avanza") or the description - so "toyota avanza" narrows instead of widening.
  const terms = q ? q.split(/\s+/).filter(Boolean) : [];
  const where = {
    ...kindWhere,
    ...(terms.length
      ? {
          AND: terms.map((term) => ({
            OR: [
              { name: { contains: term, mode: "insensitive" as const } },
              { tags: { contains: term, mode: "insensitive" as const } },
              { description: { contains: term, mode: "insensitive" as const } },
            ],
          })),
        }
      : {}),
  };

  const [items, total] = await Promise.all([
    db.stockItem.findMany({
      where,
      orderBy: { name: "asc" },
      skip,
      take: pageSize,
    }),
    db.stockItem.count({ where }),
  ]);

  return { items, total, page, pageSize };
}

export interface StockSummary {
  totalItems: number;
  partCount: number;
  consumableCount: number;
  oilCount: number;
  lowCount: number;
  outCount: number;
  inventoryValue: number;
}

/** Aggregate counts + valuation across all stock (bounded scan; fine at workshop scale). */
export async function getStockSummary(): Promise<StockSummary> {
  const items = await db.stockItem.findMany({
    select: { kind: true, quantity: true, price: true, minStock: true },
    take: 5000,
  });

  let partCount = 0;
  let consumableCount = 0;
  let oilCount = 0;
  let lowCount = 0;
  let outCount = 0;
  let inventoryValue = 0;
  for (const item of items) {
    const qty = Number(item.quantity);
    if (item.kind === StockKind.OIL) oilCount += 1;
    else if (item.kind === StockKind.CONSUMABLE) consumableCount += 1;
    else partCount += 1;
    if (qty === 0) outCount += 1;
    else if (Number(item.minStock) > 0 && qty <= Number(item.minStock)) lowCount += 1;
    inventoryValue += qty * Number(item.price);
  }

  return {
    totalItems: items.length,
    partCount,
    consumableCount,
    oilCount,
    lowCount,
    outCount,
    inventoryValue: Math.round(inventoryValue * 100) / 100,
  };
}

export async function createStockItem(
  data: {
    name: string;
    kind: StockKind;
    quality: StockQuality;
    tags: string;
    unit: string;
    quantity: number;
    minStock: number;
    price: number;
    description: string;
  },
  actor: Actor
) {
  assertCan(actor, "stock:manage");
  if (data.quantity < 0) throw new AppError("Stock quantity cannot be negative.", 400);
  if (data.kind === StockKind.PART && !Number.isInteger(data.quantity)) {
    throw new AppError("Spare-part quantities must be whole numbers.", 400);
  }

  const item = await db.$transaction(async (tx) => {
    const created = await tx.stockItem.create({
      data: {
        name: data.name,
        kind: data.kind,
        quality: data.quality,
        tags: normalizeTags(data.tags),
        unit: data.unit,
        quantity: data.quantity,
        minStock: data.minStock,
        price: data.price,
        description: data.description,
      },
    });
    if (data.quantity > 0) {
      await tx.stockMovement.create({
        data: {
          stockItemId: created.id,
          type: StockMovementType.RESTOCK,
          delta: data.quantity,
          balanceAfter: data.quantity,
          note: "Initial stock",
          createdById: actor.id,
        },
      });
    }
    await logAudit(
      {
        userId: actor.id,
        ip: actor.ip,
        action: "STOCK_CREATED",
        entityType: "StockItem",
        entityId: created.id,
        metadata: { name: created.name, quantity: created.quantity },
      },
      tx
    );
    return created;
  });

  return item;
}

/** Atomic stock adjustment inside a Prisma transaction. Prevents negative inventory under concurrency. */
export async function adjustStockQuantityTx(
  tx: Prisma.TransactionClient,
  params: {
    stockItemId: string;
    delta: number;
    type: StockMovementType;
    note?: string;
    refType?: string;
    refId?: string;
    userId?: string;
  }
) {
  const { stockItemId, delta, type, note = "", refType, refId, userId } = params;

  if (!Number.isFinite(delta) || delta === 0) {
    throw new AppError("Stock adjustment delta must be a non-zero number.", 400);
  }

  if (delta < 0) {
    const needed = Math.abs(delta);
    const updated = await tx.stockItem.updateMany({
      where: { id: stockItemId, quantity: { gte: needed } },
      data: { quantity: { decrement: needed } },
    });
    if (updated.count === 0) {
      const exists = await tx.stockItem.findUnique({ where: { id: stockItemId } });
      if (!exists) throw new AppError("Stock item not found.", 404);
      throw new AppError(
        `Insufficient stock for "${exists.name}". Available: ${exists.quantity}, requested: ${needed}.`,
        409
      );
    }
  } else {
    const exists = await tx.stockItem.findUnique({ where: { id: stockItemId } });
    if (!exists) throw new AppError("Stock item not found.", 404);
    await tx.stockItem.update({
      where: { id: stockItemId },
      data: { quantity: { increment: delta } },
    });
  }

  const item = await tx.stockItem.findUniqueOrThrow({ where: { id: stockItemId } });
  await tx.stockMovement.create({
    data: {
      stockItemId,
      type,
      delta,
      balanceAfter: item.quantity,
      note,
      refType: refType ?? null,
      refId: refId ?? null,
      createdById: userId ?? null,
    },
  });

  return item;
}

export async function updateStockItem(
  id: string,
  data: {
    name: string;
    kind: StockKind;
    quality: StockQuality;
    tags: string;
    unit: string;
    quantity: number;
    minStock: number;
    price: number;
    description: string;
  },
  actor: Actor
) {
  assertCan(actor, "stock:manage");
  if (data.quantity < 0) throw new AppError("Stock quantity cannot be negative.", 400);
  if (data.kind === StockKind.PART && !Number.isInteger(data.quantity)) {
    throw new AppError("Spare-part quantities must be whole numbers.", 400);
  }

  const item = await db.$transaction(async (tx) => {
    const existing = await tx.stockItem.findUnique({ where: { id } });
    if (!existing) throw new AppError("Stock item not found.", 404);

    const delta = data.quantity - Number(existing.quantity);
    const updated = await tx.stockItem.update({
      where: { id },
      data: {
        name: data.name,
        kind: data.kind,
        quality: data.quality,
        tags: normalizeTags(data.tags),
        unit: data.unit,
        quantity: data.quantity,
        minStock: data.minStock,
        price: data.price,
        description: data.description,
      },
    });

    if (delta !== 0) {
      await tx.stockMovement.create({
        data: {
          stockItemId: id,
          type: delta > 0 ? StockMovementType.RESTOCK : StockMovementType.MANUAL_ADJUST,
          delta,
          balanceAfter: updated.quantity,
          note: "Updated via inventory form",
          createdById: actor.id,
        },
      });
    }
    await logAudit(
      {
        userId: actor.id,
        ip: actor.ip,
        action: "STOCK_UPDATED",
        entityType: "StockItem",
        entityId: id,
        metadata: { name: updated.name, quantity: updated.quantity },
      },
      tx
    );
    return updated;
  });

  return item;
}

export async function adjustStockItem(
  stockItemId: string,
  delta: number,
  note: string,
  actor: Actor
) {
  assertCan(actor, "stock:manage");

  const item = await db.$transaction(async (tx) => {
    const adjusted = await adjustStockQuantityTx(tx, {
      stockItemId,
      delta,
      type: delta > 0 ? StockMovementType.RESTOCK : StockMovementType.MANUAL_ADJUST,
      note,
      userId: actor.id,
    });
    await logAudit(
      {
        userId: actor.id,
        ip: actor.ip,
        action: "STOCK_ADJUSTED",
        entityType: "StockItem",
        entityId: stockItemId,
        metadata: { delta, balanceAfter: adjusted.quantity, note },
      },
      tx
    );
    return adjusted;
  });

  return item;
}

export async function deleteStockItems(ids: string[], actor: Actor) {
  assertCan(actor, "stock:manage");

  return db.$transaction(async (tx) => {
    // Never erase the movement ledger: items with history cannot be deleted.
    const withHistory = await tx.stockMovement.findFirst({
      where: { stockItemId: { in: ids } },
      select: { stockItemId: true },
    });
    if (withHistory) {
      throw new AppError(
        "One or more selected items have stock movement history and cannot be deleted.",
        409
      );
    }

    const result = await tx.stockItem.deleteMany({ where: { id: { in: ids } } });
    await logAudit(
      {
        userId: actor.id,
        ip: actor.ip,
        action: "STOCK_DELETED",
        entityType: "StockItem",
        metadata: { ids, count: result.count },
      },
      tx
    );
    return result.count;
  });
}
