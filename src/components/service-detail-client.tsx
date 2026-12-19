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

const STATUS_LABELS: Record<ServiceStatus, string> = {
  OQ: "On Queue",
  IP: "In Progress",
  DN: "Done",
  PU: "Picked Up",
};

// Mirror of SERVICE_TRANSITIONS in vehicles.service.ts (client cannot import the service).
const LEGAL_TRANSITIONS: Record<ServiceStatus, ServiceStatus[]> = {
  [ServiceStatus.OQ]: [ServiceStatus.IP],
  [ServiceStatus.IP]: [ServiceStatus.DN, ServiceStatus.OQ],
  [ServiceStatus.DN]: [ServiceStatus.PU, ServiceStatus.IP],
  [ServiceStatus.PU]: [],
};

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
    setBusy(true);
    const res = await deleteTimelineEntryAction(entryId, record.id);
    setBusy(false);
    if (!res.ok) setError(res.error || "Delete failed.");
    else router.refresh();
  }

  return (
    <div>
      {error ? <p className="error" role="alert">{error}</p> : null}

      <section className="section">
        <h2 style={{ marginTop: 0 }}>Service Details</h2>
        <form onSubmit={onSaveDetails} style={{ display: "grid", gap: "0.5rem" }}>
          <label className="row">
            <span>Status:</span>
            <select value={status} onChange={(e) => setStatus(e.target.value as ServiceStatus)}>
              {([record.status, ...LEGAL_TRANSITIONS[record.status]]).filter((s, i, arr) => arr.indexOf(s) === i).map((s) => (
                <option key={s} value={s}>{STATUS_LABELS[s]} ({s})</option>
              ))}
            </select>
          </label>
          <textarea placeholder="Concern" value={concern} onChange={(e) => setConcern(e.target.value)} rows={2} />
          <textarea placeholder="Findings" value={findings} onChange={(e) => setFindings(e.target.value)} rows={2} />
          <textarea placeholder="Handled / work performed" value={handled} onChange={(e) => setHandled(e.target.value)} rows={2} />
          <div>
            <button type="submit" className="btn-primary" disabled={busy}>Save Details</button>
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
              <option value="">Pick stock item…</option>
              {stockOptions.map((s) => (
                <option key={s.id} value={s.id} disabled={s.quantity === 0}>
                  {s.name} (avail: {s.quantity}){s.quantity === 0 ? " — out of stock" : ""}
                </option>
              ))}
            </select>
          ) : (
            <input type="number" min="0" placeholder="Minutes" value={minutes} onChange={(e) => setMinutes(e.target.value)} style={{ width: 95 }} />
          )}
          <input placeholder="Description" value={description} onChange={(e) => setDescription(e.target.value)} required style={{ flex: 1, minWidth: 160 }} />
          {entryType === TimelineEntryType.PART ? (
            <input type="number" min="1" placeholder="Qty" aria-label="Quantity" value={quantity} onChange={(e) => setQuantity(e.target.value)} style={{ width: 70 }} />
          ) : null}
          <input type="number" min="0" step="0.01" placeholder="Unit price" value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} style={{ width: 120 }} />
          <button type="submit" className="btn-primary" disabled={busy}>Add Entry</button>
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
                  <td><button type="button" className="btn-danger" disabled={busy} onClick={() => onDeleteEntry(t.id)}>Delete</button></td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}
