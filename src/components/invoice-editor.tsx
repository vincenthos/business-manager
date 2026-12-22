"use client";

import { useState, FormEvent } from "react";
import { useRouter } from "next/navigation";
import { InvoiceItemType } from "@prisma/client";
import { saveInvoiceDraftAction } from "@/lib/actions/invoice.actions";
import { formatRupiah } from "@/lib/format";
import { calculateInvoiceTotals } from "@/lib/invoice-math";
import { useLocale } from "@/lib/i18n/context";

interface LineItemInput {
  type: InvoiceItemType;
  description: string;
  quantity: number;
  unitPrice: number;
  stockItemId?: string | null;
  preDeducted?: boolean;
}

/** Editor row: numerics stay strings while typing; keyId gives a stable React key. */
interface EditorLineItem {
  keyId: string;
  type: InvoiceItemType;
  description: string;
  quantity: string;
  unitPrice: string;
  stockItemId?: string | null;
  preDeducted: boolean;
}

export interface InvoiceFormInitial {
  id?: string;
  serviceRecordId?: string | null;
  date: string;
  customerName: string;
  customerAddress: string;
  customerContact: string;
  vehiclePlate: string;
  vehicleBrand: string;
  vehicleType: string;
  vehicleColor: string;
  notes: string;
  discount: number;
  tax: number;
  items: LineItemInput[];
}

function newKeyId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random()}`;
}

function toEditorItem(item: LineItemInput): EditorLineItem {
  return {
    keyId: newKeyId(),
    type: item.type,
    description: item.description,
    quantity: String(item.quantity),
    unitPrice: String(item.unitPrice),
    stockItemId: item.stockItemId ?? null,
    preDeducted: item.preDeducted ?? false,
  };
}

const EMPTY_ITEM: Omit<EditorLineItem, "keyId"> = {
  type: InvoiceItemType.SERVICE,
  description: "",
  quantity: "1",
  unitPrice: "0",
  preDeducted: false,
};

export function InvoiceEditor({ initial }: { initial: InvoiceFormInitial }) {
  const router = useRouter();
  const { t } = useLocale();
  const [date, setDate] = useState(initial.date);
  const [customerName, setCustomerName] = useState(initial.customerName);
  const [customerAddress, setCustomerAddress] = useState(initial.customerAddress);
  const [customerContact, setCustomerContact] = useState(initial.customerContact);
  const [vehiclePlate, setVehiclePlate] = useState(initial.vehiclePlate);
  const [vehicleBrand, setVehicleBrand] = useState(initial.vehicleBrand);
  const [vehicleType, setVehicleType] = useState(initial.vehicleType);
  const [vehicleColor, setVehicleColor] = useState(initial.vehicleColor);
  const [notes, setNotes] = useState(initial.notes);
  const [discount, setDiscount] = useState(String(initial.discount));
  const [tax, setTax] = useState(String(initial.tax));
  const [items, setItems] = useState<EditorLineItem[]>(() =>
    initial.items.length > 0
      ? initial.items.map(toEditorItem)
      : [{ ...EMPTY_ITEM, keyId: newKeyId() }]
  );
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  // Preview uses the exact server math (sanitized qty/price, clamped discount).
  const totals = calculateInvoiceTotals(
    items.map((i) => ({ quantity: Number(i.quantity) || 0, unitPrice: Number(i.unitPrice) || 0 })),
    Number(discount) || 0,
    Number(tax) || 0
  );

  function updateItem(keyId: string, patch: Partial<EditorLineItem>) {
    setItems((prev) => prev.map((it) => (it.keyId === keyId ? { ...it, ...patch } : it)));
  }

  function addItem() {
    setItems((prev) => [...prev, { ...EMPTY_ITEM, keyId: newKeyId() }]);
  }

  function removeItem(keyId: string) {
    setItems((prev) => (prev.length > 1 ? prev.filter((it) => it.keyId !== keyId) : prev));
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const res = await saveInvoiceDraftAction({
      id: initial.id,
      serviceRecordId: initial.serviceRecordId ?? null,
      date,
      customerName,
      customerAddress,
      customerContact,
      vehiclePlate,
      vehicleBrand,
      vehicleType,
      vehicleColor,
      notes,
      discount: Number(discount) || 0,
      tax: Number(tax) || 0,
      items: items.map((i) => ({
        type: i.type,
        description: i.description,
        quantity: Number(i.quantity) || 0,
        unitPrice: Number(i.unitPrice) || 0,
        stockItemId: i.stockItemId ?? null,
        preDeducted: i.preDeducted,
      })),
    });
    setBusy(false);
    if (!res.ok || !res.data) {
      setError(res.error || t.invoiceEditor.saveFailed);
      return;
    }
    router.push(`/invoices/${res.data.id}`);
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit}>
      <section className="section">
        <h2 style={{ marginTop: 0 }}>{t.invoiceEditor.info}</h2>
        <div className="row">
          <label>{t.invoiceEditor.dateLabel} <input name="date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required /></label>
        </div>
      </section>

      <section className="section">
        <h2 style={{ marginTop: 0 }}>{t.invoiceEditor.customerVehicle}</h2>
        <div className="row" style={{ marginBottom: "0.5rem" }}>
          <input name="customerName" placeholder={t.invoiceEditor.customerName} value={customerName} onChange={(e) => setCustomerName(e.target.value)} required />
          <input name="customerContact" placeholder={t.invoiceEditor.contact} value={customerContact} onChange={(e) => setCustomerContact(e.target.value)} />
          <input name="customerAddress" placeholder={t.invoiceEditor.address} value={customerAddress} onChange={(e) => setCustomerAddress(e.target.value)} style={{ flex: 1, minWidth: 180 }} />
        </div>
        <div className="row">
          <input name="vehiclePlate" placeholder={t.invoiceEditor.plate} value={vehiclePlate} onChange={(e) => setVehiclePlate(e.target.value)} />
          <input name="vehicleBrand" placeholder={t.invoiceEditor.brand} value={vehicleBrand} onChange={(e) => setVehicleBrand(e.target.value)} />
          <input name="vehicleType" placeholder={t.invoiceEditor.type} value={vehicleType} onChange={(e) => setVehicleType(e.target.value)} />
          <input name="vehicleColor" placeholder={t.invoiceEditor.color} value={vehicleColor} onChange={(e) => setVehicleColor(e.target.value)} />
        </div>
      </section>

      <section className="section">
        <div className="row" style={{ justifyContent: "space-between", marginBottom: "0.5rem" }}>
          <h2 style={{ margin: 0 }}>{t.invoiceEditor.lineItems}</h2>
          <button type="button" onClick={addItem} disabled={busy}>{t.invoiceEditor.addLine}</button>
        </div>
        <table>
          <thead>
            <tr>
              <th>{t.invoiceEditor.headers.type}</th>
              <th>{t.invoiceEditor.headers.description}</th>
              <th style={{ width: 80 }}>{t.invoiceEditor.headers.qty}</th>
              <th style={{ width: 140 }}>{t.invoiceEditor.headers.unitPrice}</th>
              <th style={{ width: 130 }}>{t.invoiceEditor.headers.lineTotal}</th>
              <th style={{ width: 80 }}></th>
            </tr>
          </thead>
          <tbody>
            {items.map((item, idx) => (
              <tr key={item.keyId}>
                <td>
                  <select name="type"
                    value={item.type}
                    onChange={(e) => updateItem(item.keyId, { type: e.target.value as InvoiceItemType })}
                  >
                    {Object.values(InvoiceItemType)
                      // LABOR was replaced by SERVICE; keep it visible only for
                      // legacy items that already use it.
                      .filter((type) => type !== InvoiceItemType.LABOR || item.type === InvoiceItemType.LABOR)
                      .map((type) => (
                        <option key={type} value={type}>{type}</option>
                      ))}
                  </select>
                </td>
                <td>
                  <input name="description"
                    value={item.description}
                    onChange={(e) => updateItem(item.keyId, { description: e.target.value })}
                    required
                    style={{ width: "100%" }}
                  />
                </td>
                <td>
                  <input name="quantity"
                    type="number"
                    min={item.type === "CONSUMABLE" ? "0" : "1"}
                    step={item.type === "CONSUMABLE" ? "0.5" : "1"}
                    value={item.quantity}
                    onChange={(e) => updateItem(item.keyId, { quantity: e.target.value })}
                    required
                    style={{ width: "100%" }}
                  />
                </td>
                <td>
                  <input name="unitPrice"
                    type="number"
                    min="0"
                    step="0.01"
                    value={item.unitPrice}
                    onChange={(e) => updateItem(item.keyId, { unitPrice: e.target.value })}
                    required
                    style={{ width: "100%" }}
                  />
                </td>
                <td>{formatRupiah(totals.itemTotals[idx] ?? 0, "IDR", t.locale)}</td>
                <td>
                  <button type="button" className="action-btn action-btn-danger" disabled={busy || items.length === 1} onClick={() => removeItem(item.keyId)}>{t.invoiceEditor.remove}</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="section">
        <div style={{ display: "grid", gap: "1rem" }}>
          <textarea name="notes"
            placeholder={t.invoiceEditor.notesPlaceholder}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={3}
            style={{ width: "100%" }}
          />
          <div style={{ display: "grid", gap: "0.5rem", width: "100%" }}>
            <div className="row" style={{ justifyContent: "space-between" }}>
              <span>{t.invoiceEditor.subtotalPreview}</span>
              <strong>{formatRupiah(totals.subtotal, "IDR", t.locale)}</strong>
            </div>
            <label className="row" style={{ justifyContent: "space-between" }}>
              <span>{t.invoiceEditor.discount}</span>
              <input name="discount" type="number" min="0" step="0.01" value={discount} onChange={(e) => setDiscount(e.target.value)} style={{ width: 120 }} />
            </label>
            <label className="row" style={{ justifyContent: "space-between" }}>
              <span>{t.invoiceEditor.taxFlat}</span>
              <input name="tax" type="number" min="0" step="0.01" value={tax} onChange={(e) => setTax(e.target.value)} style={{ width: 120 }} />
            </label>
            <div className="row" style={{ justifyContent: "space-between" }}>
              <span>{t.invoiceEditor.totalPreview}</span>
              <strong>{formatRupiah(totals.total, "IDR", t.locale)}</strong>
            </div>
            {error ? <p className="error" role="alert" style={{ margin: 0 }}>{error}</p> : null}
            <button type="submit" className="btn-primary" disabled={busy}>
              {busy ? t.invoiceEditor.saving : initial.id ? t.invoiceEditor.updateDraft : t.invoiceEditor.saveDraft}
            </button>
          </div>
        </div>
      </section>
    </form>
  );
}
