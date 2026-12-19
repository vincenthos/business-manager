"use client";

import { useState, FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  createPriceAction,
  deletePriceAction,
  updatePriceAction,
} from "@/lib/actions/pricing.actions";
import { formatRupiah } from "@/lib/format";

export interface PriceRow {
  id: string;
  name: string;
  price: number;
  description: string;
  active: boolean;
}

export function PricingManager({
  initialPrices,
  isAdmin,
}: {
  initialPrices: PriceRow[];
  isAdmin: boolean;
}) {
  const router = useRouter();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [description, setDescription] = useState("");
  const [active, setActive] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  function reset() {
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
    const form = document.getElementById("pricing-form");
    form?.scrollIntoView({ behavior: "smooth", block: "start" });
    form?.querySelector<HTMLInputElement>("input")?.focus();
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
      setError(res.error || "Save failed.");
      return;
    }
    reset();
    router.refresh();
  }

  async function handleDelete(id: string) {
    if (!confirm("Delete this pricing item?")) return;
    setError("");
    setBusy(true);
    const res = await deletePriceAction(id);
    setBusy(false);
    if (!res.ok) setError(res.error || "Delete failed.");
    else router.refresh();
  }

  return (
    <div>
      {error ? <p className="error" role="alert">{error}</p> : null}

      {isAdmin ? (
        <section className="section">
          <h2 style={{ marginTop: 0 }}>{editingId ? "Edit Service Price" : "Add Service Price"}</h2>
          <form id="pricing-form" onSubmit={onSubmit} className="row">
            <input placeholder="Service name" value={name} onChange={(e) => setName(e.target.value)} required />
            <input type="number" min="0" step="0.01" placeholder="Price" value={price} onChange={(e) => setPrice(e.target.value)} required style={{ width: 140 }} />
            <input placeholder="Description" value={description} onChange={(e) => setDescription(e.target.value)} style={{ flex: 1, minWidth: 180 }} />
            <label className="row"><input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} /> Active</label>
            <button type="submit" className="btn-primary" disabled={busy}>{editingId ? "Update" : "Add"}</button>
            {editingId ? <button type="button" onClick={reset}>Cancel</button> : null}
          </form>
        </section>
      ) : null}

      <section className="section">
        <table>
          <thead>
            <tr>
              <th>Service</th>
              <th>Price</th>
              <th>Description</th>
              {isAdmin ? <th>Actions</th> : null}
            </tr>
          </thead>
          <tbody>
            {initialPrices.length === 0 ? (
              <tr><td colSpan={isAdmin ? 4 : 3} className="muted">No standard prices yet.</td></tr>
            ) : (
              initialPrices.map((p) => (
                <tr key={p.id}>
                  <td>{p.name}{p.active ? null : <span className="muted"> (inactive)</span>}</td>
                  <td>{formatRupiah(p.price)}</td>
                  <td>{p.description}</td>
                  {isAdmin ? (
                    <td>
                      <div className="row">
                        <button type="button" onClick={() => startEdit(p)}>Edit</button>
                        <button type="button" className="btn-danger" disabled={busy} onClick={() => handleDelete(p.id)}>Delete</button>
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
