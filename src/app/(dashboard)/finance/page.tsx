import Link from "next/link";
import { requirePageAdmin } from "@/lib/auth";
import { getFinanceSummary } from "@/services/finance.service";
import { formatDate, formatRupiah } from "@/lib/format";
import { FinanceExpensesClient } from "@/components/finance-expenses-client";

export default async function FinancePage({
  searchParams,
}: {
  searchParams: Promise<{ year?: string; month?: string }>;
}) {
  await requirePageAdmin();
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
  const monthNames = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
  ];
  const defaultExpenseDate = summary.month
    ? `${summary.year}-${String(summary.month).padStart(2, "0")}-01`
    : undefined;

  return (
    <div>
      <div className="row" style={{ justifyContent: "space-between", marginBottom: "1rem" }}>
        <h1 style={{ margin: 0 }}>Finance Manager</h1>
        <form method="GET" className="row">
          <label>
            <span className="muted">Year </span>
            <input type="number" name="year" defaultValue={summary.year} min="2000" max="2100" style={{ width: 90 }} />
          </label>
          <label>
            <span className="muted">Month </span>
            <select name="month" defaultValue={summary.month ? String(summary.month) : ""}>
              <option value="">All months</option>
              {monthNames.map((name, i) => (
                <option key={name} value={i + 1}>{name}</option>
              ))}
            </select>
          </label>
          <button type="submit">Filter</button>
        </form>
      </div>

      <div className="grid-cards" style={{ marginBottom: "1rem" }}>
        <div className="section" style={{ margin: 0 }}>
          <div className="muted">Paid Revenue ({summary.paidInvoiceCount} invoices)</div>
          <h2 style={{ margin: "0.25rem 0 0" }}>{formatRupiah(summary.revenue)}</h2>
        </div>
        <div className="section" style={{ margin: 0 }}>
          <div className="muted">Outstanding (Issued)</div>
          <h2 style={{ margin: "0.25rem 0 0" }}>{formatRupiah(summary.outstanding)}</h2>
        </div>
        <div className="section" style={{ margin: 0 }}>
          <div className="muted">Expenses ({summary.expenseCount})</div>
          <h2 style={{ margin: "0.25rem 0 0" }}>{formatRupiah(summary.totalExpenses)}</h2>
        </div>
        <div className="section" style={{ margin: 0 }}>
          <div className="muted">Net Profit</div>
          <h2 style={{ margin: "0.25rem 0 0" }}>{formatRupiah(summary.netProfit)}</h2>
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
        <h2 style={{ marginTop: 0 }}>Paid Invoices in Period</h2>
        <table>
          <thead>
            <tr>
              <th>Number</th>
              <th>Paid Date</th>
              <th>Customer</th>
              <th>Total</th>
            </tr>
          </thead>
          <tbody>
            {summary.paidInvoices.length === 0 ? (
              <tr><td colSpan={4} className="muted">No paid invoices in this period.</td></tr>
            ) : (
              summary.paidInvoices.map((inv) => (
                <tr key={inv.id}>
                  <td><Link href={`/invoices/${inv.id}`}>{inv.invoiceNumber}</Link></td>
                  <td>{inv.paidAt ? formatDate(inv.paidAt) : formatDate(inv.date)}</td>
                  <td>{inv.customerName}</td>
                  <td>{formatRupiah(inv.total)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}
