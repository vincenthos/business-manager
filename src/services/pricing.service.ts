import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { logAudit } from "@/lib/audit";
import { assertCan, type Actor } from "@/lib/auth";

export async function listStandardPrices(
  includeInactive = true,
  options?: { search?: string; active?: boolean }
) {
  const q = options?.search?.trim();
  return db.standardPrice.findMany({
    where: {
      ...(includeInactive ? {} : { active: true }),
      ...(options?.active !== undefined ? { active: options.active } : {}),
      ...(q
        ? {
            OR: [
              { name: { contains: q, mode: "insensitive" as const } },
              { description: { contains: q, mode: "insensitive" as const } },
            ],
          }
        : {}),
    },
    orderBy: { name: "asc" },
    take: 500,
  });
}

export async function createStandardPrice(
  data: { name: string; price: number; description: string; active: boolean },
  actor: Actor
) {
  assertCan(actor, "pricing:manage");

  return db.$transaction(async (tx) => {
    const created = await tx.standardPrice.create({ data });
    await logAudit(
      {
        userId: actor.id,
        ip: actor.ip,
        action: "PRICING_CREATED",
        entityType: "StandardPrice",
        entityId: created.id,
        metadata: { name: created.name, price: Number(created.price) },
      },
      tx
    );
    return created;
  });
}

export async function updateStandardPrice(
  id: string,
  data: { name: string; price: number; description: string; active: boolean },
  actor: Actor
) {
  assertCan(actor, "pricing:manage");

  return db.$transaction(async (tx) => {
    const existing = await tx.standardPrice.findUnique({ where: { id } });
    if (!existing) throw new AppError("Standard price not found.", 404);
    const updated = await tx.standardPrice.update({ where: { id }, data });
    await logAudit(
      {
        userId: actor.id,
        ip: actor.ip,
        action: "PRICING_UPDATED",
        entityType: "StandardPrice",
        entityId: id,
        metadata: { name: updated.name, price: Number(updated.price) },
      },
      tx
    );
    return updated;
  });
}

export async function deleteStandardPrice(id: string, actor: Actor) {
  assertCan(actor, "pricing:manage");

  await db.$transaction(async (tx) => {
    const deleted = await tx.standardPrice.deleteMany({ where: { id } });
    if (deleted.count !== 1) throw new AppError("Standard price not found.", 404);
    await logAudit(
      {
        userId: actor.id,
        ip: actor.ip,
        action: "PRICING_DELETED",
        entityType: "StandardPrice",
        entityId: id,
      },
      tx
    );
  });
}
