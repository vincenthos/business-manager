import { Prisma, StockItem, StockKind, StockMovementType } from "@prisma/client";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { logAudit } from "@/lib/audit";
import { assertCan, type Actor } from "@/lib/auth";

/** Name/category fragments that mark an item as oil or other fluid. */
const OIL_TERMS = ["oil", "oli", "fluid"];

export interface PageParams {
  page?: number;
  pageSize?: number;
  kind?: StockKind;
  /** Restrict to oil/fluid items (name or category mentions oil, oli or fluid). */
  oil?: boolean;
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
  const oilWhere = params?.oil
    ? {
        AND: [
          {
            OR: OIL_TERMS.flatMap((term) => [
              { name: { contains: term, mode: "insensitive" as const } },
              { category: { contains: term, mode: "insensitive" as const } },
            ]),
          },
        ],
      }
    : {};
  const where = {
    ...kindWhere,
    ...oilWhere,
    ...(q
      ? {
          OR: [
            { name: { contains: q, mode: "insensitive" as const } },
            { category: { contains: q, mode: "insensitive" as const } },
          ],
        }
      : {}),
  };

  const [items, total] = await Promise.all([
    db.stockItem.findMany({
      where,
      orderBy: [{ category: "asc" }, { name: "asc" }],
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
    select: { kind: true, quantity: true, price: true, minStock: true, name: true, category: true },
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
    if (item.kind === StockKind.CONSUMABLE) consumableCount += 1;
    else partCount += 1;
    const haystack = `${item.name} ${item.category}`.toLowerCase();
    if (OIL_TERMS.some((term) => haystack.includes(term))) oilCount += 1;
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
    category: string;
    kind: StockKind;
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
        category: data.category,
        kind: data.kind,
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
    category: string;
    kind: StockKind;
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
        category: data.category,
        kind: data.kind,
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
