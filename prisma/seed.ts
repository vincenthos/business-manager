import { PrismaClient, Role } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const adminUsername = (process.env.SEED_ADMIN_USERNAME || "admin").trim();
  const adminPassword = process.env.SEED_ADMIN_PASSWORD;

  if (!adminPassword || adminPassword.length < 8) {
    throw new Error(
      "SEED_ADMIN_PASSWORD must be set in your environment and be at least 8 characters long."
    );
  }

  const passwordHash = await bcrypt.hash(adminPassword, 10);

  await prisma.user.upsert({
    where: { username: adminUsername },
    update: {},
    create: {
      username: adminUsername,
      passwordHash,
      role: Role.ADMIN,
    },
  });

  await prisma.shopSettings.upsert({
    where: { id: 1 },
    update: {},
    create: {
      id: 1,
      name: "AutoFix Shop",
      street: "123 Mechanic St",
      city: "Jakarta",
      phone: "0812-3456-7890",
      timezone: "Asia/Jakarta",
      currency: "IDR",
      laborCostPerMin: 0,
      itemMarkupPct: 20,
      invoicePrefix: "INV",
    },
  });

  const existingPrices = await prisma.standardPrice.count();
  if (existingPrices === 0) {
    await prisma.standardPrice.createMany({
      data: [
        { name: "Oil Change (Standard)", price: 150000, description: "Drain and refill engine oil" },
        { name: "Brake Pad Replacement", price: 200000, description: "Labor per axle" },
        { name: "Engine Tune-Up", price: 350000, description: "Spark plugs, throttle body, basic scan" },
      ],
    });
  }

  const existingStock = await prisma.stockItem.count();
  if (existingStock === 0) {
    await prisma.stockItem.createMany({
      data: [
        { name: "Synthetic Engine Oil 5W-30 (1L)", category: "Fluids", kind: "CONSUMABLE", unit: "L", quantity: 24, minStock: 4, price: 95000, description: "Full synthetic motor oil" },
        { name: "Oil Filter (Universal)", category: "Filters", kind: "PART", unit: "pcs", quantity: 15, minStock: 5, price: 45000, description: "Standard spin-on oil filter" },
        { name: "Brake Pad Set (Front)", category: "Brakes", kind: "PART", unit: "pcs", quantity: 8, minStock: 2, price: 280000, description: "Ceramic front brake pad set" },
      ],
    });
  }

  console.log("Seed completed.");
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
