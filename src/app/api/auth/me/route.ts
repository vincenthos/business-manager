import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";

export async function GET() {
  try {
    const user = await getCurrentUser();
    if (!user) {
      return NextResponse.json({ user: null }, { status: 401 });
    }
    const { id, username, role } = user;
    return NextResponse.json(
      { user: { id, username, role } },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("Session lookup error:", err);
    return NextResponse.json({ user: null }, { status: 401 });
  }
}
