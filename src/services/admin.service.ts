import { Role } from "@prisma/client";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { assertCan, hashPassword, type Actor } from "@/lib/auth";
import { logAudit } from "@/lib/audit";

export async function listUsers() {
  return db.user.findMany({
    select: {
      id: true,
      username: true,
      role: true,
      createdAt: true,
      sessions: {
        where: { expiresAt: { gt: new Date() } },
        select: { id: true },
        take: 1,
      },
    },
    orderBy: { createdAt: "asc" },
  });
}

export async function createUser(
  data: { username: string; password: string; role: Role },
  actor: Actor
) {
  assertCan(actor, "users:manage");
  const username = data.username.trim().toLowerCase();

  const existing = await db.user.findFirst({
    where: { username: { equals: username, mode: "insensitive" } },
  });
  if (existing) throw new AppError("Username already exists.", 409);

  const passwordHash = await hashPassword(data.password);
  try {
    return await db.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: { username, passwordHash, role: data.role },
        select: { id: true, username: true, role: true, createdAt: true },
      });
      await logAudit(
        {
          userId: actor.id,
          ip: actor.ip,
          action: "USER_CREATED",
          entityType: "User",
          entityId: created.id,
          metadata: { username: created.username, role: created.role },
        },
        tx
      );
      return created;
    });
  } catch (err) {
    if (err instanceof Error && "code" in err && (err as { code?: unknown }).code === "P2002") {
      throw new AppError("Username already exists.", 409);
    }
    throw err;
  }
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

export async function deleteUser(targetId: string, actor: Actor) {
  assertCan(actor, "users:manage");

  await db.$transaction(async (tx) => {
    const user = await tx.user.findUnique({ where: { id: targetId } });
    if (!user) throw new AppError("User not found.", 404);

    const adminCount = await tx.user.count({ where: { role: Role.ADMIN } });
    assertCanDeleteUser({
      actorId: actor.id,
      targetId,
      targetRole: user.role,
      adminCount,
    });

    await tx.user.delete({ where: { id: targetId } });
    await logAudit(
      {
        userId: actor.id,
        ip: actor.ip,
        action: "USER_DELETED",
        entityType: "User",
        entityId: targetId,
        metadata: { username: user.username, role: user.role },
      },
      tx
    );
  });
}

export async function updateUserRole(targetId: string, role: Role, actor: Actor) {
  assertCan(actor, "users:manage");

  await db.$transaction(async (tx) => {
    const user = await tx.user.findUnique({ where: { id: targetId } });
    if (!user) throw new AppError("User not found.", 404);
    if (user.role === role) return;

    if (user.role === Role.ADMIN) {
      const adminCount = await tx.user.count({ where: { role: Role.ADMIN } });
      if (adminCount <= 1) throw new AppError("Cannot demote the last admin account.", 403);
    }

    await tx.user.update({ where: { id: targetId }, data: { role } });
    await logAudit(
      {
        userId: actor.id,
        ip: actor.ip,
        action: "USER_ROLE_UPDATED",
        entityType: "User",
        entityId: targetId,
        metadata: { username: user.username, from: user.role, to: role },
      },
      tx
    );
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
    lotCapacity: number;
  },
  actor: Actor
) {
  assertCan(actor, "settings:manage");

  return db.$transaction(async (tx) => {
    const updated = await tx.shopSettings.upsert({
      where: { id: 1 },
      update: data,
      create: { id: 1, ...data },
    });
    await logAudit(
      {
        userId: actor.id,
        ip: actor.ip,
        action: "SHOP_SETTINGS_UPDATED",
        entityType: "ShopSettings",
        entityId: "1",
        metadata: { name: data.name, invoicePrefix: data.invoicePrefix },
      },
      tx
    );
    return updated;
  });
}

export async function listAuditLogs(limit = 100) {
  const take = Math.min(500, Math.max(1, Math.trunc(limit) || 100));
  return db.auditLog.findMany({
    include: { user: { select: { username: true } } },
    orderBy: { createdAt: "desc" },
    take,
  });
}
