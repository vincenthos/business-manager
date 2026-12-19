"use client";

import { useState, FormEvent } from "react";
import { useRouter } from "next/navigation";
import { InvoiceItemType } from "@prisma/client";
import { saveInvoiceDraftAction } from "@/lib/actions/invoice.actions";
import { formatRupiah } from "@/lib/format";

interface LineItem {
  type: InvoiceItemType;
  description: string;
  quantity: number;
  unitPrice: number;
  stockItemId?: string | null;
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
  items: LineItem[];
}

export function InvoiceEditor({ initial }: { initial: InvoiceFormInitial }) {
  const router = useRouter();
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
  const [items, setItems] = useState<LineItem[]>(
    initial.items.length > 0
      ? initial.items
      : [{ type: InvoiceItemType.SERVICE, description: "", quantity: 1, unitPrice: 0 }]
  );
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const subtotal = items.reduce((sum, i) => sum + Math.max(1, i.quantity) * Math.max(0, i.unitPrice), 0);
  const total = Math.max(0, subtotal - (Number(discount) || 0) + (Number(tax) || 0));

  function updateItem(idx: number, patch: Partial<LineItem>) {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  }

  function addItem() {
    setItems((prev) => [...prev, { type: InvoiceItemType.SERVICE, description: "", quantity: 1, unitPrice: 0 }]);
  }

  function removeItem(idx: number) {
    setItems((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev));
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
      items,
    });
    setBusy(false);
    if (!res.ok || !res.data) {
      setError(res.error || "Failed to save invoice.");
      return;
    }
    router.push(`/invoices/${res.data.id}`);
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit}>
      {error ? <p className="error">{error}</p> : null}

      <section className="section">
        <h2 style={{ marginTop: 0 }}>Invoice Info</h2>
        <div className="row">
          <label>Date: <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required /></label>
        </div>
      </section>

      <section className="section">
        <h2 style={{ marginTop: 0 }}>Customer &amp; Vehicle</h2>
        <div className="row" style={{ marginBottom: "0.5rem" }}>
          <input placeholder="Customer name *" value={customerName} onChange={(e) => setCustomerName(e.target.value)} required />
          <input placeholder="Contact" value={customerContact} onChange={(e) => setCustomerContact(e.target.value)} />
          <input placeholder="Address" value={customerAddress} onChange={(e) => setCustomerAddress(e.target.value)} style={{ flex: 1, minWidth: 180 }} />
        </div>
        <div className="row">
          <input placeholder="Plate" value={vehiclePlate} onChange={(e) => setVehiclePlate(e.target.value)} />
          <input placeholder="Brand" value={vehicleBrand} onChange={(e) => setVehicleBrand(e.target.value)} />
          <input placeholder="Type" value={vehicleType} onChange={(e) => setVehicleType(e.target.value)} />
          <input placeholder="Color" value={vehicleColor} onChange={(e) => setVehicleColor(e.target.value)} />
        </div>
      </section>

      <section className="section">
        <div className="row" style={{ justifyContent: "space-between", marginBottom: "0.5rem" }}>
          <h2 style={{ margin: 0 }}>Line Items</h2>
          <button type="button" onClick={addItem}>+ Add Line Item</button>
        </div>
        <table>
          <thead>
            <tr>
              <th>Type</th>
              <th>Description</th>
              <th style={{ width: 80 }}>Qty</th>
              <th style={{ width: 140 }}>Unit Price</th>
              <th style={{ width: 130 }}>Line Total</th>
              <th style={{ width: 80 }}></th>
            </tr>
          </thead>
          <tbody>
            {items.map((item, idx) => (
              <tr key={idx}>
                <td>
                  <select
                    value={item.type}
                    onChange={(e) => updateItem(idx, { type: e.target.value as InvoiceItemType })}
                  >
                    {Object.values(InvoiceItemType).map((t) => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </select>
                </td>
                <td>
                  <input
                    value={item.description}
                    onChange={(e) => updateItem(idx, { description: e.target.value })}
                    required
                    style={{ width: "100%" }}
                  />
                </td>
                <td>
                  <input
                    type="number"
                    min="1"
                    value={item.quantity}
                    onChange={(e) => updateItem(idx, { quantity: Number(e.target.value) })}
                    required
                    style={{ width: "100%" }}
                  />
                </td>
                <td>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={item.unitPrice}
                    onChange={(e) => updateItem(idx, { unitPrice: Number(e.target.value) })}
                    required
                    style={{ width: "100%" }}
                  />
                </td>
                <td>{formatRupiah(item.quantity * item.unitPrice)}</td>
                <td>
                  <button type="button" onClick={() => removeItem(idx)}>Remove</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="section">
        <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
          <textarea
            placeholder="Notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={3}
            style={{ flex: 1, minWidth: 220 }}
          />
          <div style={{ display: "grid", gap: "0.4rem", minWidth: 240 }}>
            <div className="row" style={{ justifyContent: "space-between" }}>
              <span>Subtotal (preview):</span>
              <strong>{formatRupiah(subtotal)}</strong>
            </div>
            <label className="row" style={{ justifyContent: "space-between" }}>
              <span>Discount:</span>
              <input type="number" min="0" step="0.01" value={discount} onChange={(e) => setDiscount(e.target.value)} style={{ width: 120 }} />
            </label>
            <label className="row" style={{ justifyContent: "space-between" }}>
              <span>Tax:</span>
              <input type="number" min="0" step="0.01" value={tax} onChange={(e) => setTax(e.target.value)} style={{ width: 120 }} />
            </label>
            <div className="row" style={{ justifyContent: "space-between" }}>
              <span>Total (preview):</span>
              <strong>{formatRupiah(total)}</strong>
            </div>
            <button type="submit" disabled={busy}>
              {busy ? "Saving..." : initial.id ? "Update Draft" : "Save Draft Invoice"}
            </button>
          </div>
        </div>
      </section>
    </form>
  );
}
