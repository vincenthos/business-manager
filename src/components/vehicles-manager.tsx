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
  const [bulkStatus, setBulkStatus] = useState<ServiceStatus>(ServiceStatus.DN);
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

  async function handleBulkStatus() {
    if (selected.size === 0) return;
    setError("");
    const res = await bulkUpdateStatusAction({
      ids: Array.from(selected),
      status: bulkStatus,
    });
    if (!res.ok) setError(res.error || "Bulk update failed.");
    else {
      setSelected(new Set());
      router.refresh();
    }
  }

  async function handleDelete(id: string) {
    if (!confirm("Delete this service record?")) return;
    const res = await deleteServiceRecordAction(id);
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
      {error ? <p className="error">{error}</p> : null}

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
            <button type="submit" disabled={busy}>Create Record</button>
          </div>
        </form>
      </section>

      <section className="section">
        <div className="row" style={{ justifyContent: "space-between", marginBottom: "0.75rem" }}>
          <h2 style={{ margin: 0 }}>Service Records ({initialRecords.length})</h2>
          <div className="row">
            <select value={bulkStatus} onChange={(e) => setBulkStatus(e.target.value as ServiceStatus)}>
              {Object.values(ServiceStatus).map((s) => (
                <option key={s} value={s}>{STATUS_LABELS[s]} ({s})</option>
              ))}
            </select>
            <button type="button" onClick={handleBulkStatus} disabled={selected.size === 0}>
              Set Status ({selected.size})
            </button>
          </div>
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
                    <input type="checkbox" checked={selected.has(r.id)} onChange={() => toggleOne(r.id)} />
                  </td>
                  <td>{formatDate(r.createdAt)}</td>
                  <td><strong>{r.plate}</strong></td>
                  <td>{[r.brand, r.type, r.color].filter(Boolean).join(" ")}</td>
                  <td>
                    {r.ownerName}
                    {r.ownerContact ? <div className="muted">{r.ownerContact}</div> : null}
                  </td>
                  <td>{STATUS_LABELS[r.status]} ({r.status})</td>
                  <td>{r.concern}</td>
                  <td>{r.timelineCount}</td>
                  <td>
                    <div className="row">
                      <Link href={`/vehicles/${r.id}`}>Open</Link>
                      {isAdmin ? <Link href={`/invoices/new?serviceRecordId=${r.id}`}>Invoice</Link> : null}
                      <button type="button" onClick={() => handleDelete(r.id)}>Delete</button>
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
