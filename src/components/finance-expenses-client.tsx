"use client";

import { useState, FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createExpenseAction, deleteExpenseAction } from "@/lib/actions/finance.actions";
import { formatDate, formatRupiah, toDateInputValue } from "@/lib/format";
import { useLocale } from "@/lib/i18n/context";

export interface ExpenseRow {
  id: string;
  date: string;
  category: string;
  description: string;
  amount: number;
}

export function FinanceExpensesClient({ expenses, defaultExpenseDate }: { expenses: ExpenseRow[]; defaultExpenseDate?: string }) {
  const router = useRouter();
  const { t } = useLocale();
  const [date, setDate] = useState(defaultExpenseDate ?? toDateInputValue(new Date()));
  const [category, setCategory] = useState("Operations");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [showForm, setShowForm] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const res = await createExpenseAction({ date, category, description, amount });
    setBusy(false);
    if (!res.ok) {
      setError(res.error || t.finance.addFailed);
      return;
    }
    setDescription("");
    setAmount("");
    setShowForm(false);
    router.refresh();
  }

  async function onDelete(id: string) {
    if (!confirm(t.finance.deleteConfirm)) return;
    setError("");
    setBusy(true);
    const res = await deleteExpenseAction(id);
    setBusy(false);
    if (!res.ok) setError(res.error || t.finance.deleteFailed);
    else router.refresh();
  }

  return (
    <section className="section">
      <div className="row" style={{ justifyContent: "space-between", marginBottom: "0.75rem" }}>
        <h2 style={{ margin: 0 }}>{t.finance.expensesTitle}</h2>
        <button type="button" className="btn-primary" disabled={busy} onClick={() => setShowForm((v) => !v)}>
          + {t.finance.newExpenseBtn}
        </button>
      </div>
      {error ? <p className="error" role="alert">{error}</p> : null}
      {showForm ? (
      <form onSubmit={onSubmit} className="row" style={{ marginBottom: "0.75rem" }}>
        <input name="date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        <input name="category" placeholder={t.finance.categoryPlaceholder} value={category} onChange={(e) => setCategory(e.target.value)} required />
        <input name="description" placeholder={t.finance.descriptionPlaceholder} value={description} onChange={(e) => setDescription(e.target.value)} required style={{ flex: 1, minWidth: 180 }} />
        <input name="amount" type="number" min="0.01" step="0.01" placeholder={t.finance.amountPlaceholder} value={amount} onChange={(e) => setAmount(e.target.value)} required style={{ width: 130 }} />
        <button type="submit" className="btn-primary" disabled={busy}>{t.finance.addExpense}</button>
        <button type="button" disabled={busy} onClick={() => setShowForm(false)}>{t.common.cancel}</button>
      </form>
      ) : null}
      <table>
        <thead>
          <tr>
            <th>{t.finance.expenseHeaders.date}</th>
            <th>{t.finance.expenseHeaders.category}</th>
            <th>{t.finance.expenseHeaders.description}</th>
            <th>{t.finance.expenseHeaders.amount}</th>
            <th>{t.finance.expenseHeaders.actions}</th>
          </tr>
        </thead>
        <tbody>
          {expenses.length === 0 ? (
            <tr><td colSpan={5} className="muted">{t.finance.emptyExpenses}</td></tr>
          ) : (
            expenses.map((e) => (
              <tr key={e.id}>
                <td>{formatDate(e.date, undefined, t.locale)}</td>
                <td>{e.category}</td>
                <td>{e.description}</td>
                <td>{formatRupiah(e.amount, "IDR", t.locale)}</td>
                <td><button type="button" className="action-btn action-btn-danger" disabled={busy} onClick={() => onDelete(e.id)}>{t.finance.delete}</button></td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </section>
  );
}
