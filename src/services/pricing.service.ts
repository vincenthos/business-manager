import { db } from "@/lib/db";
import { logAudit } from "@/lib/audit";

export async function listStandardPrices(includeInactive = true) {
  return db.standardPrice.findMany({
    where: includeInactive ? undefined : { active: true },
    orderBy: { name: "asc" },
  });
}

export async function createStandardPrice(
  data: { name: string; price: number; description: string; active: boolean },
  userId: string
) {
  const created = await db.standardPrice.create({ data });
  await logAudit({
    userId,
    action: "PRICING_CREATED",
    entityType: "StandardPrice",
    entityId: created.id,
    metadata: { name: created.name, price: Number(created.price) },
  });
  return created;
}

export async function updateStandardPrice(
  id: string,
  data: { name: string; price: number; description: string; active: boolean },
  userId: string
) {
  const updated = await db.standardPrice.update({ where: { id }, data });
  await logAudit({
    userId,
    action: "PRICING_UPDATED",
    entityType: "StandardPrice",
    entityId: id,
    metadata: { name: updated.name, price: Number(updated.price) },
  });
  return updated;
}

export async function deleteStandardPrice(id: string, userId: string) {
  await db.standardPrice.delete({ where: { id } });
  await logAudit({
    userId,
    action: "PRICING_DELETED",
    entityType: "StandardPrice",
    entityId: id,
  });
}
