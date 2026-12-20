import { execSync } from "node:child_process";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const url =
  process.env.E2E_DATABASE_URL ??
  "postgresql://postgres:postgres@localhost:5432/business_manager_e2e";

/** Migrate the isolated E2E database and ensure a known admin account exists. */
export default async function globalSetup() {
  execSync("npx prisma migrate deploy", {
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: url, DIRECT_URL: url },
  });

  process.env.DATABASE_URL = url;
  const db = new PrismaClient();
  try {
    const passwordHash = await bcrypt.hash("e2e-password-123", 10);
    await db.user.upsert({
      where: { username: "e2e" },
      update: { passwordHash, role: "ADMIN" },
      create: { username: "e2e", passwordHash, role: "ADMIN" },
    });
    await db.shopSettings.upsert({
      where: { id: 1 },
      update: {},
      create: { id: 1, name: "E2E Shop" },
    });
  } finally {
    await db.$disconnect();
  }
}
