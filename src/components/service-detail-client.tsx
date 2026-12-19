"use client";

import { useState, FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ServiceStatus, TimelineEntryType } from "@prisma/client";
import {
  addTimelineEntryAction,
  deleteTimelineEntryAction,
  updateServiceRecordAction,
} from "@/lib/actions/vehicles.actions";
import { formatDateTime, formatRupiah } from "@/lib/format";

export interface ServiceDetailProps {
  record: {
    id: string;
    status: ServiceStatus;
    concern: string;
    findings: string;
    handled: string;
    timeline: Array<{
      id: string;
      type: TimelineEntryType;
      description: string;
      minutes: number | null;
      quantity: number;
      unitPrice: number;
      stockItemName: string | null;
      createdAt: string;
    }>;
  };
  stockOptions: Array<{ id: string; name: string; quantity: number; price: number }>;
}

export function ServiceDetailClient({ record, stockOptions }: ServiceDetailProps) {
  const router = useRouter();
  const [status, setStatus] = useState<ServiceStatus>(record.status);
  const [concern, setConcern] = useState(record.concern);
  const [findings, setFindings] = useState(record.findings);
  const [handled, setHandled] = useState(record.handled);

  const [entryType, setEntryType] = useState<TimelineEntryType>(TimelineEntryType.LABOR);
  const [description, setDescription] = useState("");
  const [minutes, setMinutes] = useState("0");
  const [stockItemId, setStockItemId] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [unitPrice, setUnitPrice] = useState("0");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSaveDetails(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const res = await updateServiceRecordAction(record.id, { status, concern, findings, handled });
    setBusy(false);
    if (!res.ok) setError(res.error || "Update failed.");
    else router.refresh();
  }

  async function onAddEntry(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const res = await addTimelineEntryAction({
      serviceRecordId: record.id,
      type: entryType,
      description,
      minutes: entryType === TimelineEntryType.LABOR ? Number(minutes) : undefined,
      stockItemId: entryType === TimelineEntryType.PART && stockItemId ? stockItemId : null,
      quantity: Number(quantity),
      unitPrice: Number(unitPrice),
    });
    setBusy(false);
    if (!res.ok) {
      setError(res.error || "Failed to add timeline entry.");
      return;
    }
    setDescription("");
    setMinutes("0");
    setStockItemId("");
    setQuantity("1");
    setUnitPrice("0");
    router.refresh();
  }

  async function onDeleteEntry(entryId: string) {
    if (!confirm("Delete this timeline entry? Linked stock quantity will be restored.")) return;
    setError("");
    const res = await deleteTimelineEntryAction(entryId, record.id);
    if (!res.ok) setError(res.error || "Delete failed.");
    else router.refresh();
  }

  return (
    <div>
      {error ? <p className="error">{error}</p> : null}

      <section className="section">
        <h2 style={{ marginTop: 0 }}>Service Details</h2>
        <form onSubmit={onSaveDetails} style={{ display: "grid", gap: "0.5rem" }}>
          <label className="row">
            <span>Status:</span>
            <select value={status} onChange={(e) => setStatus(e.target.value as ServiceStatus)}>
              <option value={ServiceStatus.OQ}>On Queue (OQ)</option>
              <option value={ServiceStatus.IP}>In Progress (IP)</option>
              <option value={ServiceStatus.DN}>Done (DN)</option>
              <option value={ServiceStatus.PU}>Picked Up (PU)</option>
            </select>
          </label>
          <textarea placeholder="Concern" value={concern} onChange={(e) => setConcern(e.target.value)} rows={2} />
          <textarea placeholder="Findings" value={findings} onChange={(e) => setFindings(e.target.value)} rows={2} />
          <textarea placeholder="Handled / work performed" value={handled} onChange={(e) => setHandled(e.target.value)} rows={2} />
          <div>
            <button type="submit" disabled={busy}>Save Details</button>
          </div>
        </form>
      </section>

      <section className="section">
        <h2 style={{ marginTop: 0 }}>Workshop Timeline</h2>
        <form onSubmit={onAddEntry} className="row" style={{ marginBottom: "0.75rem" }}>
          <select value={entryType} onChange={(e) => setEntryType(e.target.value as TimelineEntryType)}>
            <option value={TimelineEntryType.LABOR}>Labor</option>
            <option value={TimelineEntryType.PART}>Part</option>
          </select>
          {entryType === TimelineEntryType.PART ? (
            <select
              value={stockItemId}
              onChange={(e) => {
                const id = e.target.value;
                setStockItemId(id);
                const found = stockOptions.find((s) => s.id === id);
                if (found) {
                  if (!description) setDescription(found.name);
                  setUnitPrice(String(found.price));
                }
              }}
            >
              <option value="">(Optional) Pick stock item</option>
              {stockOptions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} (avail: {s.quantity})
                </option>
              ))}
            </select>
          ) : (
            <input type="number" min="0" placeholder="Minutes" value={minutes} onChange={(e) => setMinutes(e.target.value)} style={{ width: 95 }} />
          )}
          <input placeholder="Description" value={description} onChange={(e) => setDescription(e.target.value)} required style={{ flex: 1, minWidth: 160 }} />
          <input type="number" min="1" placeholder="Qty" value={quantity} onChange={(e) => setQuantity(e.target.value)} style={{ width: 70 }} />
          <input type="number" min="0" step="0.01" placeholder="Unit price" value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} style={{ width: 120 }} />
          <button type="submit" disabled={busy}>Add Entry</button>
        </form>

        <table>
          <thead>
            <tr>
              <th>Time</th>
              <th>Type</th>
              <th>Description</th>
              <th>Qty / Min</th>
              <th>Unit Price</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {record.timeline.length === 0 ? (
              <tr><td colSpan={6} className="muted">No timeline entries yet.</td></tr>
            ) : (
              record.timeline.map((t) => (
                <tr key={t.id}>
                  <td>{formatDateTime(t.createdAt)}</td>
                  <td>{t.type}</td>
                  <td>
                    {t.description}
                    {t.stockItemName ? <div className="muted">Stock: {t.stockItemName}</div> : null}
                  </td>
                  <td>{t.type === TimelineEntryType.LABOR ? `${t.minutes ?? 0} min` : t.quantity}</td>
                  <td>{formatRupiah(t.unitPrice)}</td>
                  <td><button type="button" onClick={() => onDeleteEntry(t.id)}>Delete</button></td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}
