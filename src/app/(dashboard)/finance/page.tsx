import Link from "next/link";
import { requirePageAdmin } from "@/lib/auth";
import { getFinanceSummary } from "@/services/finance.service";
import { formatDate, formatRupiah } from "@/lib/format";
import { FinanceExpensesClient } from "@/components/finance-expenses-client";
import { BackLink } from "@/components/back-link";
import { getDictionary } from "@/lib/i18n/locale";

export default async function FinancePage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string; month?: string }>;
}) {
  await requirePageAdmin();
  const t = await getDictionary();
  const params = await searchParams;
  const now = new Date();
  const year = Number(params.year) || now.getFullYear();
  const rawMonth = params.month ? Number(params.month) : null;
  const month =
    rawMonth !== null && Number.isInteger(rawMonth) && rawMonth >= 1 && rawMonth <= 12
      ? rawMonth
      : rawMonth === null
        ? now.getMonth() + 1
        : null;
  const summary = await getFinanceSummary(year, month);
  const monthNames = t.finance.months;
  const defaultExpenseDate = summary.month
    ? `${summary.year}-${String(summary.month).padStart(2, "0")}-01`
    : undefined;

  return (
    <div>
      <BackLink href="/">{t.system.backToDashboard}</BackLink>
      <div className="row" style={{ justifyContent: "space-between", marginBottom: "1rem" }}>
        <h1 style={{ margin: 0 }}>{t.finance.title}</h1>
        <form method="GET" className="row">
          <label>
            <span className="muted">{t.finance.year} </span>
            <input type="number" name="year" defaultValue={summary.year} min="2000" max="2100" style={{ width: 90 }} />
          </label>
          <label>
            <span className="muted">{t.finance.month} </span>
            <select name="month" defaultValue={summary.month ? String(summary.month) : ""}>
              <option value="">{t.finance.allMonths}</option>
              {monthNames.map((name, i) => (
                <option key={name} value={i + 1}>{name}</option>
              ))}
            </select>
          </label>
          <button type="submit">{t.finance.filter}</button>
        </form>
      </div>

      <div className="grid-cards" style={{ marginBottom: "1rem" }}>
        <div className="section" style={{ margin: 0 }}>
          <div className="muted">{t.finance.revenue(summary.paidInvoiceCount)}</div>
          <h2 style={{ margin: "0.25rem 0 0" }}>{formatRupiah(summary.revenue, "IDR", t.locale)}</h2>
        </div>
        <div className="section" style={{ margin: 0 }}>
          <div className="muted">{t.finance.outstanding}</div>
          <h2 style={{ margin: "0.25rem 0 0" }}>{formatRupiah(summary.outstanding, "IDR", t.locale)}</h2>
        </div>
        <div className="section" style={{ margin: 0 }}>
          <div className="muted">{t.finance.expenses(summary.expenseCount)}</div>
          <h2 style={{ margin: "0.25rem 0 0" }}>{formatRupiah(summary.totalExpenses, "IDR", t.locale)}</h2>
        </div>
        <div className="section" style={{ margin: 0 }}>
          <div className="muted">{t.finance.netProfit}</div>
          <h2 style={{ margin: "0.25rem 0 0" }}>{formatRupiah(summary.netProfit, "IDR", t.locale)}</h2>
        </div>
      </div>

      <FinanceExpensesClient
        defaultExpenseDate={defaultExpenseDate}
        expenses={summary.expenses.map((e) => ({
          id: e.id,
          date: e.date.toISOString(),
          category: e.category,
          description: e.description,
          amount: Number(e.amount),
        }))}
      />

      <section className="section">
        <h2 style={{ marginTop: 0 }}>{t.finance.paidTitle}</h2>
        <table>
          <thead>
            <tr>
              <th>{t.finance.headers.number}</th>
              <th>{t.finance.headers.paidDate}</th>
              <th>{t.finance.headers.customer}</th>
              <th>{t.finance.headers.total}</th>
            </tr>
          </thead>
          <tbody>
            {summary.paidInvoices.length === 0 ? (
              <tr><td colSpan={4} className="muted">{t.finance.emptyPaid}</td></tr>
            ) : (
              summary.paidInvoices.map((inv) => (
                <tr key={inv.id}>
                  <td><Link href={`/invoices/${inv.id}`}>{inv.invoiceNumber}</Link></td>
                  <td>{inv.paidAt ? formatDate(inv.paidAt, undefined, t.locale) : formatDate(inv.date, undefined, t.locale)}</td>
                  <td>{inv.customerName}</td>
                  <td>{formatRupiah(inv.total, "IDR", t.locale)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}
