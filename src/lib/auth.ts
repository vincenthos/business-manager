import { createHash, randomBytes } from "crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { Role } from "@prisma/client";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";

export const SESSION_COOKIE_NAME = "bm_session";
const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

export interface SessionUser {
  id: string;
  username: string;
  role: Role;
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function getSessionSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret && process.env.NODE_ENV === "production") {
    throw new Error("SESSION_SECRET environment variable must be set in production.");
  }
  return secret || "dev-only-insecure-secret-do-not-use-in-prod";
}

function signToken(rawToken: string): string {
  const hmac = createHash("sha256")
    .update(`${rawToken}.${getSessionSecret()}`)
    .digest("hex");
  return `${rawToken}.${hmac}`;
}

function verifyAndExtractToken(cookieValue: string): string | null {
  const dotIdx = cookieValue.indexOf(".");
  if (dotIdx <= 0) return null;
  const rawToken = cookieValue.slice(0, dotIdx);
  const sig = cookieValue.slice(dotIdx + 1);
  const expected = createHash("sha256")
    .update(`${rawToken}.${getSessionSecret()}`)
    .digest("hex");
  if (sig.length !== expected.length) return null;
  // Constant-time comparison without relying on Node-specific timingSafeEqual imports
  let diff = 0;
  for (let i = 0; i < sig.length; i++) {
    diff |= sig.charCodeAt(i) ^ expected.charCodeAt(i);
  }
  return diff === 0 ? rawToken : null;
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

export async function getCurrentUser(): Promise<SessionUser | null> {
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

/** For Server Components / Pages: redirects unauthenticated users to /login. */
export async function requirePageUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/** For Admin Server Components / Pages: redirects non-admins to /. */
export async function requirePageAdmin(): Promise<SessionUser> {
  const user = await requirePageUser();
  if (user.role !== Role.ADMIN) redirect("/");
  return user;
}

/** For Server Actions / API Route Handlers: throws 401/403 AppError. */
export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) throw new AppError("Authentication required.", 401);
  return user;
}

export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireUser();
  if (user.role !== Role.ADMIN) throw new AppError("Admin access required.", 403);
  return user;
}
