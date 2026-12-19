import { InvoiceStatus } from "@prisma/client";
import { db } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { logAudit } from "@/lib/audit";

export interface PeriodRange {
  start: Date;
  end: Date;
}

/** Pure helper returning UTC date boundaries for a given year and optional month (1-12). */
export function buildPeriodRange(year: number, month?: number | null): PeriodRange {
  const safeYear = Math.max(2000, Math.min(2100, Math.trunc(year)));
  if (month && month >= 1 && month <= 12) {
    const start = new Date(Date.UTC(safeYear, month - 1, 1, 0, 0, 0, 0));
    const end = new Date(Date.UTC(safeYear, month, 1, 0, 0, 0, 0));
    return { start, end };
  }
  const start = new Date(Date.UTC(safeYear, 0, 1, 0, 0, 0, 0));
  const end = new Date(Date.UTC(safeYear + 1, 0, 1, 0, 0, 0, 0));
  return { start, end };
}

export async function getFinanceSummary(year: number, month?: number | null) {
  const { start, end } = buildPeriodRange(year, month);

  const [paidInvoices, issuedInvoices, expenses] = await Promise.all([
    db.invoice.findMany({
      where: {
        status: InvoiceStatus.PAID,
        date: { gte: start, lt: end },
      },
      select: { id: true, invoiceNumber: true, date: true, customerName: true, total: true },
      orderBy: { date: "desc" },
    }),
    db.invoice.findMany({
      where: {
        status: InvoiceStatus.ISSUED,
        date: { gte: start, lt: end },
      },
      select: { total: true },
    }),
    db.expense.findMany({
      where: { date: { gte: start, lt: end } },
      orderBy: { date: "desc" },
    }),
  ]);

  const revenue = paidInvoices.reduce((sum, inv) => sum + Number(inv.total), 0);
  const outstanding = issuedInvoices.reduce((sum, inv) => sum + Number(inv.total), 0);
  const totalExpenses = expenses.reduce((sum, exp) => sum + Number(exp.amount), 0);
  const netProfit = Math.round((revenue - totalExpenses) * 100) / 100;

  return {
    year,
    month: month ?? null,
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
  userId: string
) {
  const parsedDate = new Date(data.date);
  if (Number.isNaN(parsedDate.getTime())) throw new AppError("Invalid expense date.", 400);

  const expense = await db.expense.create({
    data: {
      date: parsedDate,
      category: data.category,
      description: data.description,
      amount: data.amount,
      createdById: userId,
    },
  });

  await logAudit({
    userId,
    action: "EXPENSE_CREATED",
    entityType: "Expense",
    entityId: expense.id,
    metadata: { category: expense.category, amount: Number(expense.amount) },
  });

  return expense;
}

export async function deleteExpense(id: string, userId: string) {
  await db.expense.delete({ where: { id } });
  await logAudit({
    userId,
    action: "EXPENSE_DELETED",
    entityType: "Expense",
    entityId: id,
  });
}
