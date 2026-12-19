"use client";

import { useState, FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  adjustStockAction,
  createStockAction,
  deleteStockAction,
  updateStockAction,
} from "@/lib/actions/stock.actions";
import { formatRupiah } from "@/lib/format";
import { useLocale } from "@/lib/i18n/context";

export interface StockRow {
  id: string;
  name: string;
  category: string;
  quantity: number;
  price: number;
  description: string;
}

export function StockManager({ initialItems, isAdmin }: { initialItems: StockRow[]; isAdmin: boolean }) {
  const router = useRouter();
  const { t } = useLocale();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [category, setCategory] = useState("General");
  const [quantity, setQuantity] = useState("0");
  const [price, setPrice] = useState("0");
  const [description, setDescription] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  function resetForm() {
    setEditingId(null);
    setName("");
    setCategory("General");
    setQuantity("0");
    setPrice("0");
    setDescription("");
  }

  function startEdit(item: StockRow) {
    setEditingId(item.id);
    setName(item.name);
    setCategory(item.category);
    setQuantity(String(item.quantity));
    setPrice(String(item.price));
    setDescription(item.description);
    setError("");
    const form = document.getElementById("stock-item-form");
    form?.scrollIntoView({ behavior: "smooth", block: "start" });
    form?.querySelector<HTMLInputElement>("input")?.focus();
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const payload = { name, category, quantity, price, description };
    const res = editingId
      ? await updateStockAction(editingId, payload)
      : await createStockAction(payload);
    setBusy(false);
    if (!res.ok) {
      setError(res.error || t.stock.saveFailed);
      return;
    }
    resetForm();
    router.refresh();
  }

  async function quickAdjust(id: string, delta: number) {
    setError("");
    setBusy(true);
    const res = await adjustStockAction({ stockItemId: id, delta, note: "Quick adjust" });
    setBusy(false);
    if (!res.ok) setError(res.error || t.stock.adjustFailed);
    else router.refresh();
  }

  async function handleBulkDelete() {
    if (selected.size === 0) return;
    if (!confirm(t.stock.deleteConfirm(selected.size))) return;
    setError("");
    setBusy(true);
    const res = await deleteStockAction(Array.from(selected));
    setBusy(false);
    if (!res.ok) setError(res.error || t.stock.deleteFailed);
    else {
      setSelected(new Set());
      router.refresh();
    }
  }

  function toggleOne(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  return (
    <div>
      {error ? <p className="error" role="alert">{error}</p> : null}

      <section className="section">
        <h2 style={{ marginTop: 0 }}>{editingId ? t.stock.editTitle : t.stock.addTitle}</h2>
        <form id="stock-item-form" onSubmit={onSubmit} className="row">
          <input name="name" placeholder={t.stock.namePlaceholder} value={name} onChange={(e) => setName(e.target.value)} required />
          <input name="category" placeholder={t.stock.categoryPlaceholder} value={category} onChange={(e) => setCategory(e.target.value)} required />
          <input name="quantity" type="number" min="0" placeholder={t.stock.qtyPlaceholder} value={quantity} onChange={(e) => setQuantity(e.target.value)} required style={{ width: 90 }} />
          <input name="price" type="number" min="0" step="0.01" placeholder={t.stock.pricePlaceholder} value={price} onChange={(e) => setPrice(e.target.value)} required style={{ width: 130 }} />
          <input name="description" placeholder={t.stock.descriptionPlaceholder} value={description} onChange={(e) => setDescription(e.target.value)} style={{ flex: 1, minWidth: 180 }} />
          <button type="submit" className="btn-primary" disabled={busy}>{editingId ? t.stock.update : t.stock.add}</button>
          {editingId ? <button type="button" onClick={resetForm}>{t.stock.cancel}</button> : null}
        </form>
      </section>

      <section className="section">
        <div className="row" style={{ justifyContent: "space-between", marginBottom: "0.75rem" }}>
          <h2 style={{ margin: 0 }}>{t.stock.inventory(initialItems.length)}</h2>
          {isAdmin ? <button type="button" className="btn-danger" onClick={handleBulkDelete} disabled={busy || selected.size === 0}>
            {t.stock.deleteSelected(selected.size)}
          </button> : null}
        </div>
        <table>
          <thead>
            <tr>
              <th style={{ width: 32 }}></th>
              <th>{t.stock.headers.name}</th>
              <th>{t.stock.headers.category}</th>
              <th>{t.stock.headers.qty}</th>
              <th>{t.stock.headers.price}</th>
              <th>{t.stock.headers.description}</th>
              <th>{t.stock.headers.actions}</th>
            </tr>
          </thead>
          <tbody>
            {initialItems.length === 0 ? (
              <tr><td colSpan={7} className="muted">{t.stock.empty}</td></tr>
            ) : (
              initialItems.map((item) => (
                <tr key={item.id}>
                  <td>
                    <input name="selected"
                      type="checkbox"
                      aria-label={t.stock.selectItem(item.name)}
                      disabled={!isAdmin}
                      checked={selected.has(item.id)}
                      onChange={() => toggleOne(item.id)}
                    />
                  </td>
                  <td>{item.name}</td>
                  <td>{item.category}</td>
                  <td>
                    <div className="row">
                      <span>{item.quantity}</span>
                      {isAdmin ? <>
                        <button type="button" aria-label={t.stock.decrease(item.name)} disabled={busy} onClick={() => quickAdjust(item.id, -1)}>-1</button>
                        <button type="button" aria-label={t.stock.increase(item.name)} disabled={busy} onClick={() => quickAdjust(item.id, 1)}>+1</button>
                      </> : null}
                    </div>
                  </td>
                  <td>{formatRupiah(item.price, "IDR", t.locale)}</td>
                  <td>{item.description}</td>
                  <td>
                    {isAdmin ? <button type="button" disabled={busy} onClick={() => startEdit(item)}>Edit</button> : <span className="muted">{t.stock.readOnly}</span>}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}
