import { Role } from "@prisma/client";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { hashPassword } from "@/lib/auth";
import { logAudit } from "@/lib/audit";

export async function listUsers() {
  return db.user.findMany({
    select: { id: true, username: true, role: true, createdAt: true },
    orderBy: { createdAt: "asc" },
  });
}

export async function createUser(
  data: { username: string; password: string; role: Role },
  actorId: string
) {
  const existing = await db.user.findUnique({ where: { username: data.username } });
  if (existing) throw new AppError("Username already exists.", 409);

  const passwordHash = await hashPassword(data.password);
  const created = await db.user.create({
    data: { username: data.username, passwordHash, role: data.role },
    select: { id: true, username: true, role: true, createdAt: true },
  });

  await logAudit({
    userId: actorId,
    action: "USER_CREATED",
    entityType: "User",
    entityId: created.id,
    metadata: { username: created.username, role: created.role },
  });

  return created;
}

/** Pure policy guard so unit tests can verify last-admin & self-delete rules directly. */
export function assertCanDeleteUser(params: {
  actorId: string;
  targetId: string;
  targetRole: Role;
  adminCount: number;
}): void {
  if (params.actorId === params.targetId) {
    throw new AppError("You cannot delete your own account.", 400);
  }
  if (params.targetRole === Role.ADMIN && params.adminCount <= 1) {
    throw new AppError("Cannot delete the last admin account.", 403);
  }
}

export async function deleteUser(targetId: string, actorId: string) {
  const target = await db.$transaction(async (tx) => {
    const user = await tx.user.findUnique({ where: { id: targetId } });
    if (!user) throw new AppError("User not found.", 404);

    const adminCount = await tx.user.count({ where: { role: Role.ADMIN } });
    assertCanDeleteUser({
      actorId,
      targetId,
      targetRole: user.role,
      adminCount,
    });

    await tx.user.delete({ where: { id: targetId } });
    return user;
  });

  await logAudit({
    userId: actorId,
    action: "USER_DELETED",
    entityType: "User",
    entityId: targetId,
    metadata: { username: target.username, role: target.role },
  });
}

export async function getShopSettings() {
  return db.shopSettings.upsert({
    where: { id: 1 },
    update: {},
    create: { id: 1 },
  });
}

export async function updateShopSettings(
  data: {
    name: string;
    street: string;
    city: string;
    phone: string;
    timezone: string;
    currency: string;
    laborCostPerMin: number;
    itemMarkupPct: number;
    invoicePrefix: string;
  },
  actorId: string
) {
  const updated = await db.shopSettings.upsert({
    where: { id: 1 },
    update: data,
    create: { id: 1, ...data },
  });

  await logAudit({
    userId: actorId,
    action: "SHOP_SETTINGS_UPDATED",
    entityType: "ShopSettings",
    entityId: "1",
    metadata: { name: data.name, invoicePrefix: data.invoicePrefix },
  });

  return updated;
}

export async function listAuditLogs(limit = 100) {
  return db.auditLog.findMany({
    include: { user: { select: { username: true } } },
    orderBy: { createdAt: "desc" },
    take: limit,
  });
}
