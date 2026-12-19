import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";

export interface AuditInput {
  userId?: string | null;
  action: string;
  entityType?: string;
  entityId?: string;
  ip?: string | null;
  metadata?: Prisma.InputJsonValue;
}

type AuditClient = Pick<Prisma.TransactionClient, "auditLog">;

/**
 * Write an audit row.
 *
 * - With a transaction client: the audit row joins the mutation's transaction,
 *   so the mutation rolls back if the audit write fails (atomic, D9).
 * - Without one (best-effort paths such as login attempts): errors are logged
 *   and swallowed so the primary flow is not broken by an audit outage.
 */
export async function logAudit(input: AuditInput, tx?: AuditClient): Promise<void> {
  const data = {
    userId: input.userId ?? null,
    action: input.action,
    entityType: input.entityType ?? null,
    entityId: input.entityId ?? null,
    ip: input.ip ?? null,
    metadata: input.metadata,
  };

  if (tx) {
    await tx.auditLog.create({ data });
    return;
  }

  try {
    await db.auditLog.create({ data });
  } catch (err) {
    console.error("Failed to write audit log:", err);
  }
}
