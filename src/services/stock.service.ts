import { Prisma, StockItem, StockMovementType } from "@prisma/client";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { logAudit } from "@/lib/audit";
import { assertAdmin, type Actor } from "@/lib/auth";

export interface PageParams {
  page?: number;
  pageSize?: number;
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
  const where = q
    ? {
        OR: [
          { name: { contains: q, mode: "insensitive" as const } },
          { category: { contains: q, mode: "insensitive" as const } },
        ],
      }
    : undefined;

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

export async function createStockItem(
  data: {
    name: string;
    category: string;
    quantity: number;
    price: number;
    description: string;
  },
  actor: Actor
) {
  assertAdmin(actor);
  if (data.quantity < 0) throw new AppError("Stock quantity cannot be negative.", 400);

  const item = await db.$transaction(async (tx) => {
    const created = await tx.stockItem.create({
      data: {
        name: data.name,
        category: data.category,
        quantity: data.quantity,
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

  if (!Number.isInteger(delta) || delta === 0) {
    throw new AppError("Stock adjustment delta must be a non-zero integer.", 400);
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
    quantity: number;
    price: number;
    description: string;
  },
  actor: Actor
) {
  assertAdmin(actor);
  if (data.quantity < 0) throw new AppError("Stock quantity cannot be negative.", 400);

  const item = await db.$transaction(async (tx) => {
    const existing = await tx.stockItem.findUnique({ where: { id } });
    if (!existing) throw new AppError("Stock item not found.", 404);

    const delta = data.quantity - existing.quantity;
    const updated = await tx.stockItem.update({
      where: { id },
      data: {
        name: data.name,
        category: data.category,
        quantity: data.quantity,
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
  assertAdmin(actor);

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
  assertAdmin(actor);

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
