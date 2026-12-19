import { db } from "@/lib/db";

const WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_ATTEMPTS = 5;

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: Date;
}

/** DB-backed login rate limiter (works reliably across Vercel serverless instances). */
export async function checkLoginRateLimit(key: string): Promise<RateLimitResult> {
  const now = new Date();
  const existing = await db.loginAttempt.findUnique({ where: { key } });

  if (!existing || existing.resetAt.getTime() <= now.getTime()) {
    return {
      allowed: true,
      remaining: MAX_ATTEMPTS,
      resetAt: new Date(now.getTime() + WINDOW_MS),
    };
  }

  const remaining = Math.max(0, MAX_ATTEMPTS - existing.count);
  return {
    allowed: existing.count < MAX_ATTEMPTS,
    remaining,
    resetAt: existing.resetAt,
  };
}

export async function recordFailedLogin(key: string): Promise<void> {
  const now = new Date();
  const resetAt = new Date(now.getTime() + WINDOW_MS);

  await db.$transaction(async (tx) => {
    const existing = await tx.loginAttempt.findUnique({ where: { key } });
    if (!existing || existing.resetAt.getTime() <= now.getTime()) {
      await tx.loginAttempt.upsert({
        where: { key },
        update: { count: 1, resetAt },
        create: { key, count: 1, resetAt },
      });
    } else {
      await tx.loginAttempt.update({
        where: { key },
        data: { count: { increment: 1 } },
      });
    }
  });
}

export async function clearFailedLogins(key: string): Promise<void> {
  await db.loginAttempt.deleteMany({ where: { key } });
}
