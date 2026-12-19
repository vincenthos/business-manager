import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { createSession, verifyPassword } from "@/lib/auth";
import { checkLoginRateLimit, clearFailedLogins, recordFailedLogin } from "@/lib/rate-limit";
import { logAudit } from "@/lib/audit";
import { loginSchema } from "@/lib/validation/schemas";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid credentials payload." },
        { status: 400 }
      );
    }

    const { username, password } = parsed.data;
    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      req.headers.get("x-real-ip") ||
      "unknown";
    const rateKey = `${ip}:${username.toLowerCase()}`;

    const rate = await checkLoginRateLimit(rateKey);
    if (!rate.allowed) {
      await logAudit({
        action: "LOGIN_RATE_LIMITED",
        ip,
        metadata: { username },
      });
      return NextResponse.json(
        { error: "Too many login attempts. Please try again later." },
        { status: 429 }
      );
    }

    const user = await db.user.findUnique({ where: { username } });
    if (!user || !(await verifyPassword(password, user.passwordHash))) {
      await recordFailedLogin(rateKey);
      await logAudit({
        action: "LOGIN_FAILED",
        ip,
        metadata: { username, reason: user ? "invalid_password" : "user_not_found" },
      });
      return NextResponse.json({ error: "Invalid username or password." }, { status: 401 });
    }

    await clearFailedLogins(rateKey);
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
