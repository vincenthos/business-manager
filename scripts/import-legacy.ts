/**
 * Optional one-time legacy data importer.
 * Usage:
 *   npm run import:legacy -- path/to/legacy-export.json
 *
 * Expected JSON shape (all keys optional):
 * {
 *   "shop": { "name": "", "street": "", "city": "", "phone": "" },
 *   "stock": [{ "name": "", "category": "", "quantity": 0, "price": 0, "description": "" }],
 *   "standardPrices": [{ "name": "", "price": 0, "description": "" }],
 *   "expenses": [{ "date": "2026-01-15", "category": "General", "description": "", "amount": 0 }]
 * }
 */
import fs from "fs";
import path from "path";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const fileArg = process.argv[2];
  if (!fileArg) {
    console.error("Usage: npm run import:legacy -- <path-to-json>");
    process.exit(1);
  }

  const fullPath = path.resolve(fileArg);
  const raw = JSON.parse(fs.readFileSync(fullPath, "utf8"));

  if (raw.shop && typeof raw.shop === "object") {
    await prisma.shopSettings.upsert({
      where: { id: 1 },
      update: {
        name: raw.shop.name || "AutoFix Shop",
        street: raw.shop.street || "",
        city: raw.shop.city || "Jakarta",
        phone: raw.shop.phone || "",
      },
      create: {
        id: 1,
        name: raw.shop.name || "AutoFix Shop",
        street: raw.shop.street || "",
        city: raw.shop.city || "Jakarta",
        phone: raw.shop.phone || "",
      },
    });
    console.log("Imported shop settings.");
  }

  if (Array.isArray(raw.stock)) {
    for (const s of raw.stock) {
      const exists = await prisma.stockItem.findFirst({ where: { name: s.name } });
      if (!exists) {
        await prisma.stockItem.create({
          data: {
            name: String(s.name || "Unnamed"),
            category: String(s.category || "General"),
            quantity: Math.max(0, Math.trunc(Number(s.quantity) || 0)),
            price: Math.max(0, Number(s.price) || 0),
            description: String(s.description || ""),
          },
        });
      }
    }
    console.log(`Processed ${raw.stock.length} stock item(s).`);
  }

  if (Array.isArray(raw.standardPrices)) {
    for (const p of raw.standardPrices) {
      const exists = await prisma.standardPrice.findFirst({ where: { name: p.name } });
      if (!exists) {
        await prisma.standardPrice.create({
          data: {
            name: String(p.name || "Service"),
            price: Math.max(0, Number(p.price) || 0),
            description: String(p.description || ""),
          },
        });
      }
    }
    console.log(`Processed ${raw.standardPrices.length} standard price(s).`);
  }

  if (Array.isArray(raw.expenses)) {
    for (const e of raw.expenses) {
      const d = new Date(e.date);
      if (Number.isNaN(d.getTime())) continue;
      await prisma.expense.create({
        data: {
          date: d,
          category: String(e.category || "General"),
          description: String(e.description || "Imported expense"),
          amount: Math.max(0.01, Number(e.amount) || 0.01),
        },
      });
    }
    console.log(`Processed ${raw.expenses.length} expense(s).`);
  }

  console.log("Legacy import finished.");
}

main()
  .catch((err) => {
    console.error("Import error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
