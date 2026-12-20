import { createHash, createHmac, randomBytes, timingSafeEqual } from "crypto";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { Role } from "@prisma/client";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { can, type Permission } from "@/lib/permissions";

export const SESSION_COOKIE_NAME = "bm_session";
const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

/**
 * Verified bcrypt hash of a random throwaway value. Login compares against
 * this when the username does not exist so response timing does not reveal
 * whether an account exists (username enumeration).
 */
export const DUMMY_PASSWORD_HASH =
  "$2b$10$SbBnxbAGkRkL5i6vHpZpl.ab9VBh1bE6.dAh5z.Arcq8yjuYulRBu";

export interface SessionUser {
  id: string;
  username: string;
  role: Role;
  /** Client IP attached by requireUser/requireAdmin for audit trails (may be null). */
  ip?: string | null;
}

/** The authenticated actor passed into services; services enforce permissions on it. */
export type Actor = SessionUser;

/** Throw 403 unless the actor's role grants the permission. Services call this as their authoritative check. */
export function assertCan(actor: Actor, permission: Permission): void {
  if (!can(actor.role, permission)) {
    throw new AppError("You do not have permission for this action.", 403);
  }
}

/**
 * Client IP for audit/rate-limit. `x-forwarded-for` is only trusted when
 * TRUST_PROXY=1 (a known proxy strips client-supplied values); otherwise
 * `x-real-ip` wins. Spoofable first-hop values are ignored by default.
 */
export async function getClientIp(): Promise<string | null> {
  const h = await headers();
  if (process.env.TRUST_PROXY === "1") {
    const forwarded = h.get("x-forwarded-for")?.split(",")[0]?.trim();
    if (forwarded) return forwarded;
  }
  return h.get("x-real-ip")?.trim() || h.get("x-forwarded-for")?.split(",")[0]?.trim() || null;
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function getSessionSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (secret && secret.length >= 32) return secret;
  if (process.env.ALLOW_INSECURE_DEV_SECRET === "1") {
    return "dev-only-insecure-secret-do-not-use-in-prod";
  }
  throw new Error(
    "SESSION_SECRET must be set to a random value of at least 32 characters " +
      "(generate: node -e \"console.log(require('crypto').randomBytes(32).toString('hex'))\"). " +
      "For throwaway local dev only, set ALLOW_INSECURE_DEV_SECRET=1."
  );
}

function signToken(rawToken: string): string {
  const sig = createHmac("sha256", getSessionSecret()).update(rawToken).digest("hex");
  return `${rawToken}.${sig}`;
}

function verifyAndExtractToken(cookieValue: string): string | null {
  const dotIdx = cookieValue.indexOf(".");
  if (dotIdx <= 0) return null;
  const rawToken = cookieValue.slice(0, dotIdx);
  const sig = cookieValue.slice(dotIdx + 1);
  const expected = createHmac("sha256", getSessionSecret()).update(rawToken).digest("hex");
  const sigBuf = Buffer.from(sig, "utf8");
  const expBuf = Buffer.from(expected, "utf8");
  if (sigBuf.length !== expBuf.length) return null;
  return timingSafeEqual(sigBuf, expBuf) ? rawToken : null;
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function verifyPassword(password: string, passwordHash: string): Promise<boolean> {
  return bcrypt.compare(password, passwordHash);
}

export async function createSession(userId: string): Promise<void> {
  const rawToken = randomBytes(32).toString("hex");
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);

  await db.session.create({
    data: { tokenHash, userId, expiresAt },
  });

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, signToken(rawToken), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession(): Promise<void> {
  const cookieStore = await cookies();
  const value = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (value) {
    const rawToken = verifyAndExtractToken(value);
    if (rawToken) {
      await db.session.deleteMany({ where: { tokenHash: hashToken(rawToken) } });
    }
  }
  cookieStore.delete(SESSION_COOKIE_NAME);
}

async function getCurrentUserUncached(): Promise<SessionUser | null> {
  const cookieStore = await cookies();
  const value = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!value) return null;

  const rawToken = verifyAndExtractToken(value);
  if (!rawToken) return null;

  const session = await db.session.findUnique({
    where: { tokenHash: hashToken(rawToken) },
    include: {
      user: {
        select: { id: true, username: true, role: true },
      },
    },
  });

  if (!session) return null;
  if (session.expiresAt.getTime() <= Date.now()) {
    await db.session.deleteMany({ where: { id: session.id } });
    return null;
  }

  return session.user;
}

/** Request-cached session lookup (layout + page + action share one DB hit per request). */
export const getCurrentUser = cache(getCurrentUserUncached);

/** For Server Components / Pages: redirects unauthenticated users to /login. */
export async function requirePageUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/** For Server Components / Pages: redirects users without the permission to /. */
export async function requirePagePermission(permission: Permission): Promise<SessionUser> {
  const user = await requirePageUser();
  if (!can(user.role, permission)) redirect("/dashboard");
  return user;
}

/** For Server Actions / API Route Handlers: throws 401/403 AppError. Attaches client IP for audit. */
export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) throw new AppError("Authentication required.", 401);
  if (user.ip === undefined) {
    try {
      user.ip = await getClientIp();
    } catch {
      user.ip = null;
    }
  }
  return user;
}

/** For Server Actions / API Route Handlers: throws 403 unless the actor has the permission. */
export async function requirePermission(permission: Permission): Promise<SessionUser> {
  const user = await requireUser();
  if (!can(user.role, permission)) {
    throw new AppError("You do not have permission for this action.", 403);
  }
  return user;
}
