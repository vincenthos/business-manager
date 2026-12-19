import { Prisma, StockMovementType } from "@prisma/client";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { logAudit } from "@/lib/audit";

export async function listStockItems(search?: string) {
  const q = search?.trim();
  return db.stockItem.findMany({
    where: q
      ? {
          OR: [
            { name: { contains: q, mode: "insensitive" } },
            { category: { contains: q, mode: "insensitive" } },
          ],
        }
      : undefined,
    orderBy: [{ category: "asc" }, { name: "asc" }],
  });
}

export async function getStockItem(id: string) {
  return db.stockItem.findUnique({
    where: { id },
    include: {
      movements: { orderBy: { createdAt: "desc" }, take: 50 },
    },
  });
}

export async function createStockItem(
  data: {
    name: string;
    category: string;
    quantity: number;
    price: number;
    description: string;
  },
  userId: string
) {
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
          createdById: userId,
        },
      });
    }
    return created;
  });

  await logAudit({
    userId,
    action: "STOCK_CREATED",
    entityType: "StockItem",
    entityId: item.id,
    metadata: { name: item.name, quantity: item.quantity },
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
  } else if (delta > 0) {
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
  userId: string
) {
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
          createdById: userId,
        },
      });
    }
    return updated;
  });

  await logAudit({
    userId,
    action: "STOCK_UPDATED",
    entityType: "StockItem",
    entityId: id,
    metadata: { name: item.name, quantity: item.quantity },
  });

  return item;
}

export async function adjustStockItem(
  stockItemId: string,
  delta: number,
  note: string,
  userId: string
) {
  const item = await db.$transaction((tx) =>
    adjustStockQuantityTx(tx, {
      stockItemId,
      delta,
      type: delta > 0 ? StockMovementType.RESTOCK : StockMovementType.MANUAL_ADJUST,
      note,
      userId,
    })
  );

  await logAudit({
    userId,
    action: "STOCK_ADJUSTED",
    entityType: "StockItem",
    entityId: stockItemId,
    metadata: { delta, balanceAfter: item.quantity, note },
  });

  return item;
}

export async function deleteStockItems(ids: string[], userId: string) {
  const result = await db.stockItem.deleteMany({ where: { id: { in: ids } } });
  await logAudit({
    userId,
    action: "STOCK_DELETED",
    entityType: "StockItem",
    metadata: { ids, count: result.count },
  });
  return result.count;
}
