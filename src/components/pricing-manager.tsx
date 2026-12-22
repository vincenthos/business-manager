"use client";

import { useState, FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  createPriceAction,
  deletePriceAction,
  updatePriceAction,
} from "@/lib/actions/pricing.actions";
import { formatRupiah } from "@/lib/format";
import { useLocale } from "@/lib/i18n/context";

export interface PriceRow {
  id: string;
  name: string;
  price: number;
  description: string;
  active: boolean;
}

export function PricingManager({
  initialPrices,
  canManage,
  children,
}: {
  initialPrices: PriceRow[];
  canManage: boolean;
  children?: ReactNode;
}) {
  const router = useRouter();
  const { t } = useLocale();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [description, setDescription] = useState("");
  const [active, setActive] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [showForm, setShowForm] = useState(false);

  function reset() {
    setShowForm(false);
    setEditingId(null);
    setName("");
    setPrice("");
    setDescription("");
    setActive(true);
  }

  function startEdit(p: PriceRow) {
    setEditingId(p.id);
    setName(p.name);
    setPrice(String(p.price));
    setDescription(p.description);
    setActive(p.active);
    setShowForm(true);
    requestAnimationFrame(() => {
      const form = document.getElementById("pricing-form");
      form?.scrollIntoView({ behavior: "smooth", block: "start" });
      form?.querySelector<HTMLInputElement>("input")?.focus();
    });
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const payload = { name, price, description, active };
    const res = editingId
      ? await updatePriceAction(editingId, payload)
      : await createPriceAction(payload);
    setBusy(false);
    if (!res.ok) {
      setError(res.error || t.pricing.saveFailed);
      return;
    }
    reset();
    router.refresh();
  }

  async function handleDelete(id: string) {
    if (!confirm(t.pricing.deleteConfirm)) return;
    setError("");
    setBusy(true);
    const res = await deletePriceAction(id);
    setBusy(false);
    if (!res.ok) setError(res.error || t.pricing.deleteFailed);
    else router.refresh();
  }

  return (
    <div>
      {error ? <p className="error" role="alert">{error}</p> : null}

      <div className="row" style={{ justifyContent: "space-between", marginBottom: "1rem" }}>
        <h1 style={{ margin: 0 }}>{t.pricing.title}</h1>
        {canManage ? (
          <button type="button" className="btn-primary" disabled={busy} onClick={() => setShowForm((v) => !v)}>
            + {t.pricing.newPriceBtn}
          </button>
        ) : null}
      </div>

      {children}
      {canManage && showForm ? (
        <section className="section">
          <h2 style={{ marginTop: 0 }}>{editingId ? t.pricing.editTitle : t.pricing.addTitle}</h2>
          <form id="pricing-form" onSubmit={onSubmit} className="row">
            <input name="name" placeholder={t.pricing.namePlaceholder} value={name} onChange={(e) => setName(e.target.value)} required />
            <input name="price" type="number" min="0" step="0.01" placeholder={t.pricing.pricePlaceholder} value={price} onChange={(e) => setPrice(e.target.value)} required style={{ width: 140 }} />
            <input name="description" placeholder={t.pricing.descriptionPlaceholder} value={description} onChange={(e) => setDescription(e.target.value)} style={{ flex: 1, minWidth: 180 }} />
            <label className="row"><input name="active" type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> {t.pricing.active}</label>
            <button type="submit" className="btn-primary" disabled={busy}>{editingId ? t.pricing.update : t.pricing.add}</button>
            <button type="button" onClick={reset}>{t.pricing.cancel}</button>
          </form>
        </section>
      ) : null}

      <section className="section">
        <table>
          <thead>
            <tr>
              <th>{t.pricing.headers.service}</th>
              <th>{t.pricing.headers.price}</th>
              <th>{t.pricing.headers.description}</th>
              {canManage ? <th>{t.pricing.headers.actions}</th> : null}
            </tr>
          </thead>
          <tbody>
            {initialPrices.length === 0 ? (
              <tr><td colSpan={canManage ? 4 : 3} className="muted">{t.pricing.empty}</td></tr>
            ) : (
              initialPrices.map((p) => (
                <tr key={p.id}>
                  <td>{p.name}{p.active ? null : <span className="muted">{t.pricing.inactive}</span>}</td>
                  <td>{formatRupiah(p.price, "IDR", t.locale)}</td>
                  <td>{p.description}</td>
                  {canManage ? (
                    <td>
                      <div className="row">
                        <button type="button" className="action-btn" onClick={() => startEdit(p)}>{t.pricing.edit}</button>
                        <button type="button" className="action-btn action-btn-danger" disabled={busy} onClick={() => handleDelete(p.id)}>{t.pricing.delete}</button>
                      </div>
                    </td>
                  ) : null}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}
