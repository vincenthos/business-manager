import { NextResponse } from "next/server";
import { destroySession, getClientIp, getCurrentUser } from "@/lib/auth";
import { logAudit } from "@/lib/audit";

export async function POST() {
  try {
    const user = await getCurrentUser();
    const ip = await getClientIp().catch(() => null);
    await destroySession();
    if (user) {
      await logAudit({ userId: user.id, action: "LOGOUT", ip });
    }
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error("Logout error:", err);
    return NextResponse.json({ error: "Failed to log out." }, { status: 500 });
  }
}
