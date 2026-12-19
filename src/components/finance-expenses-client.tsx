"use client";

import { useState, FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createExpenseAction, deleteExpenseAction } from "@/lib/actions/finance.actions";
import { formatDate, formatRupiah, toDateInputValue } from "@/lib/format";

export interface ExpenseRow {
  id: string;
  date: string;
  category: string;
  description: string;
  amount: number;
}

export function FinanceExpensesClient({ expenses, defaultExpenseDate }: { expenses: ExpenseRow[]; defaultExpenseDate?: string }) {
  const router = useRouter();
  const [date, setDate] = useState(defaultExpenseDate ?? toDateInputValue(new Date()));
  const [category, setCategory] = useState("Operations");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const res = await createExpenseAction({ date, category, description, amount });
    setBusy(false);
    if (!res.ok) {
      setError(res.error || "Failed to add expense.");
      return;
    }
    setDescription("");
    setAmount("");
    router.refresh();
  }

  async function onDelete(id: string) {
    if (!confirm("Delete this expense?")) return;
    setError("");
    setBusy(true);
    const res = await deleteExpenseAction(id);
    setBusy(false);
    if (!res.ok) setError(res.error || "Delete failed.");
    else router.refresh();
  }

  return (
    <section className="section">
      <h2 style={{ marginTop: 0 }}>Expenses</h2>
      {error ? <p className="error" role="alert">{error}</p> : null}
      <form onSubmit={onSubmit} className="row" style={{ marginBottom: "0.75rem" }}>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        <input placeholder="Category" value={category} onChange={(e) => setCategory(e.target.value)} required />
        <input placeholder="Description" value={description} onChange={(e) => setDescription(e.target.value)} required style={{ flex: 1, minWidth: 180 }} />
        <input type="number" min="0.01" step="0.01" placeholder="Amount" value={amount} onChange={(e) => setAmount(e.target.value)} required style={{ width: 130 }} />
        <button type="submit" className="btn-primary" disabled={busy}>Add Expense</button>
      </form>
      <table>
        <thead>
          <tr>
            <th>Date</th>
            <th>Category</th>
            <th>Description</th>
            <th>Amount</th>
            <th>Actions</th>
          </tr>
        </thead>
        <tbody>
          {expenses.length === 0 ? (
            <tr><td colSpan={5} className="muted">No expenses in this period.</td></tr>
          ) : (
            expenses.map((e) => (
              <tr key={e.id}>
                <td>{formatDate(e.date)}</td>
                <td>{e.category}</td>
                <td>{e.description}</td>
                <td>{formatRupiah(e.amount)}</td>
                <td><button type="button" className="btn-danger" disabled={busy} onClick={() => onDelete(e.id)}>Delete</button></td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </section>
  );
}
