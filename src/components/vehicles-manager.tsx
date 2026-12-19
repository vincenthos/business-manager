"use client";

import { useState, FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ServiceStatus } from "@prisma/client";
import {
  bulkUpdateStatusAction,
  createServiceRecordAction,
  deleteServiceRecordAction,
} from "@/lib/actions/vehicles.actions";
import { formatDate } from "@/lib/format";

export interface VehicleRecordRow {
  id: string;
  plate: string;
  brand: string;
  type: string;
  color: string;
  ownerName: string;
  ownerContact: string;
  status: ServiceStatus;
  concern: string;
  timelineCount: number;
  createdAt: string;
}

const STATUS_LABELS: Record<ServiceStatus, string> = {
  OQ: "On Queue",
  IP: "In Progress",
  DN: "Done",
  PU: "Picked Up",
};

export function VehiclesManager({
  initialRecords,
  isAdmin,
}: {
  initialRecords: VehicleRecordRow[];
  isAdmin: boolean;
}) {
  const router = useRouter();
  const [ownerName, setOwnerName] = useState("");
  const [ownerAddress, setOwnerAddress] = useState("");
  const [ownerContact, setOwnerContact] = useState("");
  const [plate, setPlate] = useState("");
  const [brand, setBrand] = useState("");
  const [type, setType] = useState("");
  const [color, setColor] = useState("");
  const [concern, setConcern] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkStatus, setBulkStatus] = useState<ServiceStatus | "">("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const res = await createServiceRecordAction({
      ownerName,
      ownerAddress,
      ownerContact,
      plate,
      brand,
      type,
      color,
      status: ServiceStatus.OQ,
      concern,
      findings: "",
      handled: "",
    });
    setBusy(false);
    if (!res.ok) {
      setError(res.error || "Failed to create record.");
      return;
    }
    setOwnerName("");
    setOwnerAddress("");
    setOwnerContact("");
    setPlate("");
    setBrand("");
    setType("");
    setColor("");
    setConcern("");
    router.refresh();
  }

  // Prune selection ids that no longer exist after refreshes elsewhere.
  const visibleSelected = new Set([...selected].filter((id) => initialRecords.some((r) => r.id === id)));

  async function handleBulkStatus() {
    if (visibleSelected.size === 0) return;
    if (!bulkStatus) {
      setError("Choose a status first.");
      return;
    }
    setError("");
    setBusy(true);
    const res = await bulkUpdateStatusAction({
      ids: Array.from(visibleSelected),
      status: bulkStatus,
    });
    setBusy(false);
    if (!res.ok) setError(res.error || "Bulk update failed.");
    else {
      setSelected(new Set());
      router.refresh();
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("Delete this service record? Stock used by it will be restored.")) return;
    setError("");
    setBusy(true);
    const res = await deleteServiceRecordAction(id);
    setBusy(false);
    if (!res.ok) setError(res.error || "Delete failed.");
    else router.refresh();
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
        <h2 style={{ marginTop: 0 }}>New Service Record</h2>
        <form onSubmit={onCreate} style={{ display: "grid", gap: "0.5rem" }}>
          <div className="row">
            <input placeholder="Owner name *" value={ownerName} onChange={(e) => setOwnerName(e.target.value)} required />
            <input placeholder="Contact / phone" value={ownerContact} onChange={(e) => setOwnerContact(e.target.value)} />
            <input placeholder="Address" value={ownerAddress} onChange={(e) => setOwnerAddress(e.target.value)} style={{ flex: 1, minWidth: 180 }} />
          </div>
          <div className="row">
            <input placeholder="Plate *" value={plate} onChange={(e) => setPlate(e.target.value)} required />
            <input placeholder="Brand" value={brand} onChange={(e) => setBrand(e.target.value)} />
            <input placeholder="Type / model" value={type} onChange={(e) => setType(e.target.value)} />
            <input placeholder="Color" value={color} onChange={(e) => setColor(e.target.value)} />
          </div>
          <div className="row">
            <textarea placeholder="Customer concern" value={concern} onChange={(e) => setConcern(e.target.value)} rows={2} style={{ flex: 1 }} />
            <button type="submit" className="btn-primary" disabled={busy}>Create Record</button>
          </div>
        </form>
      </section>

      <section className="section">
        <div className="row" style={{ justifyContent: "space-between", marginBottom: "0.75rem" }}>
          <h2 style={{ margin: 0 }}>Service Records ({initialRecords.length})</h2>
          {isAdmin ? (
          <div className="row">
            <select aria-label="Bulk status" value={bulkStatus} onChange={(e) => setBulkStatus(e.target.value as ServiceStatus)}>
              <option value="" disabled>Select status…</option>
              {Object.values(ServiceStatus).map((s) => (
                <option key={s} value={s}>{STATUS_LABELS[s]} ({s})</option>
              ))}
            </select>
            <button type="button" onClick={handleBulkStatus} disabled={busy || visibleSelected.size === 0}>
              Set Status ({visibleSelected.size})
            </button>
          </div>
          ) : null}
        </div>
        <table>
          <thead>
            <tr>
              <th style={{ width: 32 }}></th>
              <th>Date</th>
              <th>Plate</th>
              <th>Vehicle</th>
              <th>Owner</th>
              <th>Status</th>
              <th>Concern</th>
              <th>Timeline</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {initialRecords.length === 0 ? (
              <tr><td colSpan={9} className="muted">No service records yet.</td></tr>
            ) : (
              initialRecords.map((r) => (
                <tr key={r.id}>
                  <td>
                    <input type="checkbox" aria-label={"Select record " + r.plate} disabled={!isAdmin} checked={selected.has(r.id)} onChange={() => toggleOne(r.id)} />
                  </td>
                  <td>{formatDate(r.createdAt)}</td>
                  <td><strong>{r.plate}</strong></td>
                  <td>{[r.brand, r.type, r.color].filter(Boolean).join(" ")}</td>
                  <td>
                    {r.ownerName}
                    {r.ownerContact ? <div className="muted">{r.ownerContact}</div> : null}
                  </td>
                  <td><span className={`badge badge-${r.status.toLowerCase()}`}>{STATUS_LABELS[r.status]} ({r.status})</span></td>
                  <td>{r.concern}</td>
                  <td>{r.timelineCount}</td>
                  <td>
                    <div className="row">
                      <Link href={`/vehicles/${r.id}`}>Open</Link>
                      {isAdmin ? <Link href={`/invoices/new?serviceRecordId=${r.id}`}>Invoice</Link> : null}
                      {isAdmin ? <button type="button" className="btn-danger" disabled={busy} onClick={() => handleDelete(r.id)}>Delete</button> : null}
                    </div>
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
