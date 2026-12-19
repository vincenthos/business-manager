import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { createSession, DUMMY_PASSWORD_HASH, getClientIp, verifyPassword } from "@/lib/auth";
import { checkLoginRateLimit, clearFailedLogins, recordFailedLogin } from "@/lib/rate-limit";
import { logAudit } from "@/lib/audit";
import { loginSchema } from "@/lib/validation/schemas";
import { validationMessage } from "@/lib/errors";

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  try {
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: validationMessage(parsed.error) }, { status: 400 });
    }

    const { username, password } = parsed.data;
    const normalizedUsername = username.trim().toLowerCase();
    const ip = (await getClientIp()) ?? req.headers.get("x-real-ip") ?? "unknown";
    const rateKey = `${ip}:${normalizedUsername}`;

    const rate = await checkLoginRateLimit(rateKey, ip);
    if (!rate.allowed) {
      await logAudit({
        action: "LOGIN_RATE_LIMITED",
        ip,
        metadata: { username: normalizedUsername },
      });
      const retryAfterSec = Math.max(
        1,
        Math.ceil((rate.resetAt.getTime() - Date.now()) / 1000)
      );
      return NextResponse.json(
        { error: "Too many login attempts. Please try again later." },
        { status: 429, headers: { "Retry-After": String(retryAfterSec) } }
      );
    }

    // Case-insensitive lookup tolerates legacy mixed-case usernames;
    // new accounts are stored lowercase (see createUser).
    const user = await db.user.findFirst({
      where: { username: { equals: normalizedUsername, mode: "insensitive" } },
    });

    // Always run bcrypt (dummy hash for unknown users) to avoid timing enumeration.
    const passwordOk = await verifyPassword(password, user?.passwordHash ?? DUMMY_PASSWORD_HASH);

    if (!user || !passwordOk) {
      await recordFailedLogin(rateKey, ip);
      await logAudit({
        action: "LOGIN_FAILED",
        ip,
        metadata: { username: normalizedUsername, reason: user ? "invalid_password" : "user_not_found" },
      });
      return NextResponse.json({ error: "Invalid username or password." }, { status: 401 });
    }

    await clearFailedLogins(rateKey, ip);
    await createSession(user.id);
    await logAudit({
      userId: user.id,
      action: "LOGIN_SUCCESS",
      ip,
      metadata: { username: user.username },
    });

    return NextResponse.json({
      user: { id: user.id, username: user.username, role: user.role },
    });
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json({ error: "Internal server error." }, { status: 500 });
  }
}
