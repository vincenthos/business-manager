"use client";

import { Fragment, useState, FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { StockKind, StockQuality } from "@prisma/client";
import {
  createStockAction,
  deleteStockAction,
  updateStockAction,
} from "@/lib/actions/stock.actions";
import { formatQuantity, formatRupiah } from "@/lib/format";
import { useLocale } from "@/lib/i18n/context";

export interface StockRow {
  id: string;
  name: string;
  tags: string;
  kind: StockKind;
  quality: StockQuality;
  unit: string;
  quantity: number;
  minStock: number;
  price: number;
  description: string;
}

export type StockKindFilter = StockKind | "ALL";

export function StockManager({
  initialItems,
  canManage,
  kindFilter,
  searchQuery,
  counts,
  children,
}: {
  initialItems: StockRow[];
  canManage: boolean;
  kindFilter: StockKindFilter;
  searchQuery: string;
  counts: { all: number; part: number; consumable: number; oil: number };
  children?: ReactNode;
}) {
  const router = useRouter();
  const { t } = useLocale();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [tags, setTags] = useState("");
  const [kind, setKind] = useState<StockKind>("PART");
  const [quality, setQuality] = useState<StockQuality>("NEW");
  const [unit, setUnit] = useState("pcs");
  const [quantity, setQuantity] = useState("0");
  const [minStock, setMinStock] = useState("0");
  const [price, setPrice] = useState("0");
  const [description, setDescription] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [showForm, setShowForm] = useState(false);

  function resetForm() {
    setShowForm(false);
    setEditingId(null);
    setName("");
    setTags("");
    setKind("PART");
    setQuality("NEW");
    setUnit("pcs");
    setQuantity("0");
    setMinStock("0");
    setPrice("0");
    setDescription("");
  }

  function startEdit(item: StockRow) {
    setEditingId(item.id);
    setName(item.name);
    setTags(item.tags);
    setKind(item.kind);
    setQuality(item.quality);
    setUnit(item.unit);
    setQuantity(String(item.quantity));
    setMinStock(String(item.minStock));
    setPrice(String(item.price));
    setDescription(item.description);
    setError("");
    setShowForm(true);
    requestAnimationFrame(() => {
      const form = document.getElementById("stock-item-form");
      form?.scrollIntoView({ behavior: "smooth", block: "start" });
      form?.querySelector<HTMLInputElement>("input")?.focus();
    });
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const payload = { name, kind, quality, tags, unit, quantity, minStock: Number(minStock) || 0, price, description };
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

  /** Deliberate quantity stepping in the edit form (saved only on Update). */
  function stepQuantity(delta: number) {
    const step = kind === "PART" ? 1 : 0.5;
    const next = Math.round(((Number(quantity) || 0) + delta * step) * 1000) / 1000;
    setQuantity(String(Math.max(0, next)));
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
      <div className="row" style={{ justifyContent: "space-between", marginBottom: "1rem" }}>
        <h1 style={{ margin: 0 }}>{t.stock.title}</h1>
        {canManage ? (
          <button type="button" className="btn-primary" disabled={busy} onClick={() => setShowForm((v) => !v)}>
            + {t.stock.newItemBtn}
          </button>
        ) : null}
      </div>

      {children}

      {error ? <p className="error" role="alert">{error}</p> : null}

      <div className="row" style={{ marginBottom: "1rem" }} role="group" aria-label={t.stock.kindLabel}>
        <Link
          href={`/stock?${searchQuery ? `q=${encodeURIComponent(searchQuery)}&` : ""}kind=PART`}
          className={`button-link${kindFilter === "PART" ? " btn-primary" : ""}`}
        >
          {t.stock.tabs.spareParts} ({counts.part})
        </Link>
        <Link
          href={`/stock?${searchQuery ? `q=${encodeURIComponent(searchQuery)}&` : ""}kind=CONSUMABLE`}
          className={`button-link${kindFilter === "CONSUMABLE" ? " btn-primary" : ""}`}
        >
          {t.stock.tabs.consumables} ({counts.consumable})
        </Link>
        <Link
          href={`/stock?${searchQuery ? `q=${encodeURIComponent(searchQuery)}&` : ""}kind=OIL`}
          className={`button-link${kindFilter === "OIL" ? " btn-primary" : ""}`}
        >
          {t.stock.tabs.oil} ({counts.oil})
        </Link>
        <Link
          href={`/stock${searchQuery ? `?q=${encodeURIComponent(searchQuery)}` : ""}`}
          className={`button-link${kindFilter === "ALL" ? " btn-primary" : ""}`}
        >
          {t.stock.tabs.all} ({counts.all})
        </Link>
      </div>

      {canManage && showForm ? (
      <section className="section">
        <h2 style={{ marginTop: 0 }}>{editingId ? t.stock.editTitle : t.stock.addTitle}</h2>
        <form id="stock-item-form" onSubmit={onSubmit} className="row">
          <input name="name" placeholder={t.stock.namePlaceholder} value={name} onChange={(e) => setName(e.target.value)} required />
          <input name="tags" placeholder={t.stock.tagsPlaceholder} value={tags} onChange={(e) => setTags(e.target.value)} style={{ flex: 1, minWidth: 180 }} />
          <select name="kind" aria-label={t.stock.kindLabel} value={kind} onChange={(e) => setKind(e.target.value as StockKind)}>
            <option value="PART">{t.stock.kindPart}</option>
            <option value="CONSUMABLE">{t.stock.kindConsumable}</option>
            <option value="OIL">{t.stock.kindOil}</option>
          </select>
          <select name="quality" aria-label={t.stock.qualityLabel} value={quality} onChange={(e) => setQuality(e.target.value as StockQuality)}>
            <option value="NEW">{t.stock.qualityNew}</option>
            <option value="USED">{t.stock.qualityUsed}</option>
          </select>
          <input name="unit" placeholder={t.stock.unitPlaceholder} value={unit} onChange={(e) => setUnit(e.target.value)} required style={{ width: 130 }} />
          {editingId ? (
            <button type="button" aria-label={t.stock.stepDown} disabled={busy} onClick={() => stepQuantity(-1)}>-</button>
          ) : null}
          <input name="quantity" type="number" min="0" step={kind === "PART" ? "1" : "0.5"} placeholder={t.stock.qtyPlaceholder} value={quantity} onChange={(e) => setQuantity(e.target.value)} required style={{ width: 90 }} />
          {editingId ? (
            <button type="button" aria-label={t.stock.stepUp} disabled={busy} onClick={() => stepQuantity(1)}>+</button>
          ) : null}
          <input name="minStock" type="number" min="0" step={kind === "PART" ? "1" : "0.5"} placeholder={t.stock.minStockPlaceholder} value={minStock} onChange={(e) => setMinStock(e.target.value)} style={{ width: 110 }} />
          <input name="price" type="number" min="0" step="0.01" placeholder={t.stock.pricePlaceholder} value={price} onChange={(e) => setPrice(e.target.value)} required style={{ width: 130 }} />
          <input name="description" placeholder={t.stock.descriptionPlaceholder} value={description} onChange={(e) => setDescription(e.target.value)} style={{ flex: 1, minWidth: 180 }} />
          <button type="submit" className="btn-primary" disabled={busy}>{editingId ? t.stock.update : t.stock.add}</button>
          <button type="button" onClick={resetForm}>{t.stock.cancel}</button>
        </form>
      </section>
      ) : null}

      <section className="section">
        <div className="row" style={{ justifyContent: "space-between", marginBottom: "0.75rem" }}>
          <h2 style={{ margin: 0 }}>{t.stock.inventory(initialItems.length)}</h2>
          {canManage ? <button type="button" className="btn-danger" onClick={handleBulkDelete} disabled={busy || selected.size === 0}>
            {t.stock.deleteSelected(selected.size)}
          </button> : null}
        </div>
        <table className="stock-table">
          <thead>
            <tr>
              <th style={{ width: 32 }}></th>
              <th>{t.stock.headers.name}</th>
              <th>{t.stock.headers.qty}</th>
              <th>{t.stock.headers.unit}</th>
              <th>{t.stock.headers.price}</th>
            </tr>
            <tr>
              <th></th>
              <th>{t.stock.headers.descriptions}</th>
              <th>{t.stock.headers.type}</th>
              <th colSpan={2}>{t.stock.headers.tags}</th>
            </tr>
          </thead>
          <tbody>
            {initialItems.length === 0 ? (
              <tr><td colSpan={5} className="muted">{t.stock.empty}</td></tr>
            ) : (
              initialItems.map((item) => (
                <Fragment key={item.id}>
                  <tr className="stock-line-1">
                    <td rowSpan={2}>
                      <input name="selected"
                        type="checkbox"
                        aria-label={t.stock.selectItem(item.name)}
                        disabled={!canManage}
                        checked={selected.has(item.id)}
                        onChange={() => toggleOne(item.id)}
                      />
                    </td>
                    <td><strong>{item.name}</strong></td>
                    <td>
                      <div className="row">
                        <span>{formatQuantity(item.quantity, item.unit)}</span>
                        {item.quantity === 0 ? (
                          <span className="badge badge-void">{t.stock.outOfStock}</span>
                        ) : item.minStock > 0 && item.quantity <= item.minStock ? (
                          <span className="badge badge-oq">{t.stock.low}</span>
                        ) : null}
                      </div>
                    </td>
                    <td>{item.unit}</td>
                    <td>{formatRupiah(item.price, "IDR", t.locale)}</td>
                  </tr>
                  <tr className="stock-line-2">
                    <td className="muted">{item.description || "-"}</td>
                    <td>
                      <div className="row">
                        <span className={`badge ${item.kind === "PART" ? "badge-ip" : "badge-oq"}`}>
                          {item.kind === "PART" ? t.stock.kindPart : item.kind === "OIL" ? t.stock.kindOil : t.stock.kindConsumable}
                        </span>
                        <span className={`badge ${item.quality === "USED" ? "badge-oq" : "badge-ip"}`}>
                          {item.quality === "USED" ? t.stock.qualityUsed : t.stock.qualityNew}
                        </span>
                      </div>
                    </td>
                    <td colSpan={2}>
                      <div className="row" style={{ justifyContent: "space-between" }}>
                        <div className="row">
                          {item.tags
                            ? item.tags.split(",").map((tag) => tag.trim()).filter(Boolean).map((tag) => (
                                <span key={tag} className="badge">{tag}</span>
                              ))
                            : <span className="muted">-</span>}
                        </div>
                        {canManage ? <button type="button" className="action-btn" disabled={busy} onClick={() => startEdit(item)}>{t.stock.edit}</button> : <span className="muted">{t.stock.readOnly}</span>}
                      </div>
                    </td>
                  </tr>
                </Fragment>
              ))
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}
