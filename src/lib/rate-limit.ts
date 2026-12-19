import { db } from "@/lib/db";

const WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const MAX_ATTEMPTS = 5; // per ip:username
const MAX_IP_ATTEMPTS = 30; // per ip across all usernames (spraying ceiling)

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAt: Date;
}

function evaluate(count: number, resetAt: Date, max: number, now: Date): RateLimitResult {
  if (resetAt.getTime() <= now.getTime()) {
    return { allowed: true, remaining: max, resetAt: new Date(now.getTime() + WINDOW_MS) };
  }
  return {
    allowed: count < max,
    remaining: Math.max(0, max - count),
    resetAt,
  };
}

/**
 * DB-backed login rate limiter (works reliably across Vercel serverless instances).
 * `key` is `ip:username`; `ipKey` (optional) is the bare `ip:<ip>` spray ceiling.
 */
export async function checkLoginRateLimit(
  key: string,
  ipKey?: string
): Promise<RateLimitResult> {
  const now = new Date();
  const keys = ipKey ? [key, `ip:${ipKey}`] : [key];
  const rows = await db.loginAttempt.findMany({ where: { key: { in: keys } } });
  const byKey = new Map(rows.map((r) => [r.key, r]));

  const userResult = (() => {
    const row = byKey.get(key);
    if (!row) return { allowed: true, remaining: MAX_ATTEMPTS, resetAt: new Date(now.getTime() + WINDOW_MS) };
    return evaluate(row.count, row.resetAt, MAX_ATTEMPTS, now);
  })();

  if (!ipKey) return userResult;

  const ipRow = byKey.get(`ip:${ipKey}`);
  const ipResult = !ipRow
    ? { allowed: true, remaining: MAX_IP_ATTEMPTS, resetAt: new Date(now.getTime() + WINDOW_MS) }
    : evaluate(ipRow.count, ipRow.resetAt, MAX_IP_ATTEMPTS, now);

  if (userResult.allowed && ipResult.allowed) return userResult;
  // Blocked: report whichever window blocks with the smaller remaining allowance.
  return userResult.remaining <= ipResult.remaining ? userResult : ipResult;
}

/**
 * Atomically increment both counters in one transaction and purge expired rows.
 * Returns the per-username count after incrementing.
 */
export async function recordFailedLogin(key: string, ipKey?: string): Promise<number> {
  const now = new Date();
  const resetAt = new Date(now.getTime() + WINDOW_MS);
  const keys = ipKey ? [key, `ip:${ipKey}`] : [key];

  return db.$transaction(async (tx) => {
    // Opportunistic purge so LoginAttempt cannot grow forever.
    await tx.loginAttempt.deleteMany({
      where: { resetAt: { lt: now }, key: { notIn: keys } },
    });

    let userCount = 0;
    for (const k of keys) {
      const row = await tx.loginAttempt.findUnique({ where: { key: k } });
      if (!row || row.resetAt.getTime() <= now.getTime()) {
        await tx.loginAttempt.upsert({
          where: { key: k },
          update: { count: 1, resetAt },
          create: { key: k, count: 1, resetAt },
        });
        if (k === key) userCount = 1;
      } else {
        const updated = await tx.loginAttempt.update({
          where: { key: k },
          data: { count: { increment: 1 } },
        });
        if (k === key) userCount = updated.count;
      }
    }
    return userCount;
  });
}

export async function clearFailedLogins(key: string, ipKey?: string): Promise<void> {
  const keys = ipKey ? [key, `ip:${ipKey}`] : [key];
  await db.loginAttempt.deleteMany({ where: { key: key } });
  // Only clear the per-username counter on success; the per-IP spray counter
  // deliberately survives so one valid login cannot reset an attacker's budget.
  void keys;
}
