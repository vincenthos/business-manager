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

export async function logAudit(input: AuditInput): Promise<void> {
  try {
    await db.auditLog.create({
      data: {
        userId: input.userId ?? null,
        action: input.action,
        entityType: input.entityType ?? null,
        entityId: input.entityId ?? null,
        ip: input.ip ?? null,
        metadata: input.metadata,
      },
    });
  } catch (err) {
    // Audit logging must not break primary request flow if transient DB error occurs
    console.error("Failed to write audit log:", err);
  }
}
