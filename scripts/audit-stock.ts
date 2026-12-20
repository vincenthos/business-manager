/**
 * Read-only stock audit. Run with: npm run audit:stock
 *
 * Flags:
 *  1. Items whose last recorded stock movement balance differs from the item quantity.
 *  2. Invoice items that deducted stock although the source service record's
 *     timeline already deducted the same stock item (the pre-`preDeducted` bug).
 */
import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

async function main() {
  let problems = 0;

  const items = await db.stockItem.findMany({
    include: { movements: { orderBy: { createdAt: "desc" }, take: 1 } },
  });
  for (const item of items) {
    const last = item.movements[0];
    if (!last) continue;
    if (Number(last.balanceAfter) !== Number(item.quantity)) {
      problems++;
      console.log(
        `[balance] ${item.name}: quantity=${Number(item.quantity)} but last movement balance=${Number(last.balanceAfter)} (movement ${last.id}, ${last.type})`
      );
    }
  }

  const suspects = await db.invoiceItem.findMany({
    where: {
      stockItemId: { not: null },
      preDeducted: false,
      invoice: { serviceRecordId: { not: null }, status: { in: ["ISSUED", "PAID"] } },
    },
    select: {
      id: true,
      stockItemId: true,
      quantity: true,
      invoice: {
        select: {
          invoiceNumber: true,
          serviceRecord: {
            select: {
              id: true,
              timeline: { where: { stockItemId: { not: null } }, select: { stockItemId: true, quantity: true } },
            },
          },
        },
      },
    },
  });
  for (const s of suspects) {
    const timeline = s.invoice.serviceRecord?.timeline.filter(
      (t) => t.stockItemId === s.stockItemId
    );
    if (timeline && timeline.length > 0) {
      problems++;
      console.log(
        `[double-deduct] invoice ${s.invoice.invoiceNumber}: item ${s.stockItemId} qty ${Number(s.quantity)} was also consumed by service record ${s.invoice.serviceRecord?.id} timeline`
      );
    }
  }

  console.log(problems === 0 ? "Stock audit clean." : `${problems} issue(s) found.`);
  process.exitCode = problems === 0 ? 0 : 1;
}

main().finally(() => db.$disconnect());
