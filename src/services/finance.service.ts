import { InvoiceStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { logAudit } from "@/lib/audit";
import { assertCan, type Actor } from "@/lib/auth";
import { buildShopPeriodRange, getShopTimezone, DEFAULT_TIMEZONE } from "@/lib/shop-time";

export interface PeriodRange {
  start: Date;
  end: Date;
}

/**
 * Pure helper: period boundaries [start, end) for a year + optional month.
 * Defaults to UTC (back-compat for existing tests); production callers pass
 * the shop timezone via buildShopPeriodRange in shop-time.
 */
export function buildPeriodRange(
  year: number,
  month?: number | null,
  timeZone: string = "UTC"
): PeriodRange {
  return buildShopPeriodRange(year, month, timeZone || DEFAULT_TIMEZONE);
}

export async function getFinanceSummary(year: number, month?: number | null) {
  const timeZone = await getShopTimezone();
  const { start, end } = buildShopPeriodRange(year, month, timeZone);
  const safeYear = Math.max(2000, Math.min(2100, Math.trunc(year)));
  const safeMonth = month && month >= 1 && month <= 12 ? month : null;

  const [paidInvoices, issuedInvoices, expenses] = await db.$transaction(async (tx) => {
    return Promise.all([
      tx.invoice.findMany({
        // Revenue is recognized when paid (paidAt), not on the invoice date.
        where: {
          status: InvoiceStatus.PAID,
          paidAt: { gte: start, lt: end },
        },
        select: {
          id: true,
          invoiceNumber: true,
          date: true,
          paidAt: true,
          customerName: true,
          total: true,
        },
        orderBy: { paidAt: "desc" },
      }),
      tx.invoice.findMany({
        where: {
          status: InvoiceStatus.ISSUED,
          date: { gte: start, lt: end },
        },
        select: { total: true },
      }),
      tx.expense.findMany({
        where: { date: { gte: start, lt: end } },
        orderBy: { date: "desc" },
      }),
    ]);
  });

  const revenue = paidInvoices.reduce((sum, inv) => sum + Number(inv.total), 0);
  const outstanding = issuedInvoices.reduce((sum, inv) => sum + Number(inv.total), 0);
  const totalExpenses = expenses.reduce((sum, exp) => sum + Number(exp.amount), 0);
  const netProfit = Math.round((revenue - totalExpenses) * 100) / 100;

  return {
    year: safeYear,
    month: safeMonth,
    revenue,
    outstanding,
    totalExpenses,
    netProfit,
    paidInvoiceCount: paidInvoices.length,
    expenseCount: expenses.length,
    paidInvoices,
    expenses,
  };
}

export async function createExpense(
  data: { date: string; category: string; description: string; amount: number },
  actor: Actor
) {
  assertCan(actor, "finance:manage");

  const parsedDate = new Date(`${data.date}T00:00:00.000Z`);
  if (Number.isNaN(parsedDate.getTime())) throw new AppError("Invalid expense date.", 400);

  return db.$transaction(async (tx) => {
    const expense = await tx.expense.create({
      data: {
        date: parsedDate,
        category: data.category,
        description: data.description,
        amount: data.amount,
        createdById: actor.id,
      },
    });
    await logAudit(
      {
        userId: actor.id,
        ip: actor.ip,
        action: "EXPENSE_CREATED",
        entityType: "Expense",
        entityId: expense.id,
        metadata: { category: expense.category, amount: Number(expense.amount) },
      },
      tx
    );
    return expense;
  });
}

export async function deleteExpense(id: string, actor: Actor) {
  assertCan(actor, "finance:manage");

  await db.$transaction(async (tx) => {
    const deleted = await tx.expense.deleteMany({ where: { id } });
    if (deleted.count !== 1) throw new AppError("Expense not found.", 404);
    await logAudit(
      {
        userId: actor.id,
        ip: actor.ip,
        action: "EXPENSE_DELETED",
        entityType: "Expense",
        entityId: id,
      },
      tx
    );
  });
}
