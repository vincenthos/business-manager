import { NextResponse } from "next/server";
import { db } from "@/lib/db";

export async function GET() {
  try {
    await db.$queryRaw`SELECT 1`;
    return NextResponse.json({ status: "ok", db: "connected" });
  } catch (err) {
    console.error("Health check DB error:", err);
    return NextResponse.json({ status: "error", db: "disconnected" }, { status: 503 });
  }
}
