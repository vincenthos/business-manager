"use client";

import { useState, FormEvent, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ServiceStatus, type Role } from "@prisma/client";
import {
  bulkUpdateStatusAction,
  createServiceRecordAction,
  deleteServiceRecordAction,
} from "@/lib/actions/vehicles.actions";
import { formatDate } from "@/lib/format";
import { can } from "@/lib/permissions";
import { useLocale } from "@/lib/i18n/context";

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

export function VehiclesManager({
  initialRecords,
  role,
  tab,
  statusCounts,
  lotCapacity,
  children,
}: {
  initialRecords: VehicleRecordRow[];
  role: Role;
  tab: "overview" | "records";
  statusCounts: Record<ServiceStatus, number>;
  lotCapacity: number;
  children?: ReactNode;
}) {
  const router = useRouter();
  const { t } = useLocale();
  const canBulkStatus = can(role, "record:bulk-status");
  const canInvoice = can(role, "invoice:manage");
  const canDelete = can(role, "record:delete");
  // A car still occupies the lot until it is picked up.
  const occupied = statusCounts.OQ + statusCounts.IP + statusCounts.DN;
  const capacityPct =
    lotCapacity > 0 ? Math.min(100, Math.round((occupied / lotCapacity) * 100)) : 0;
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
  const [showForm, setShowForm] = useState(false);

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
      setError(res.error || t.vehicles.createFailed);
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
    setShowForm(false);
    router.refresh();
  }

  // Prune selection ids that no longer exist after refreshes elsewhere.
  const visibleSelected = new Set([...selected].filter((id) => initialRecords.some((r) => r.id === id)));

  async function handleBulkStatus() {
    if (visibleSelected.size === 0) return;
    if (!bulkStatus) {
      setError(t.vehicles.chooseStatus);
      return;
    }
    setError("");
    setBusy(true);
    const res = await bulkUpdateStatusAction({
      ids: Array.from(visibleSelected),
      status: bulkStatus,
    });
    setBusy(false);
    if (!res.ok) setError(res.error || t.vehicles.bulkFailed);
    else {
      setSelected(new Set());
      router.refresh();
    }
  }

  async function handleDelete(id: string) {
    if (!confirm(t.vehicles.deleteConfirm)) return;
    setError("");
    setBusy(true);
    const res = await deleteServiceRecordAction(id);
    setBusy(false);
    if (!res.ok) setError(res.error || t.vehicles.deleteFailed);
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
      <div className="row" style={{ justifyContent: "space-between", marginBottom: "1rem" }}>
        <h1 style={{ margin: 0 }}>{t.vehicles.title}</h1>
        <button type="button" className="btn-primary" disabled={busy} onClick={() => setShowForm((v) => !v)}>
          + {t.vehicles.newRecordBtn}
        </button>
      </div>

      <div className="row" style={{ marginBottom: "1rem" }} role="tablist">
        <Link
          href="/vehicles"
          role="tab"
          aria-selected={tab === "overview"}
          className={`button-link${tab === "overview" ? " btn-primary" : ""}`}
        >
          {t.vehicles.tabs.overview}
        </Link>
        <Link
          href="/vehicles?tab=records"
          role="tab"
          aria-selected={tab === "records"}
          className={`button-link${tab === "records" ? " btn-primary" : ""}`}
        >
          {t.vehicles.tabs.records}
        </Link>
      </div>

      {children}

      {error ? <p className="error" role="alert">{error}</p> : null}

      {showForm ? (
      <section className="section">
        <h2 style={{ marginTop: 0 }}>{t.vehicles.newRecord}</h2>
        <form onSubmit={onCreate} style={{ display: "grid", gap: "0.5rem" }}>
          <div className="row">
            <input name="ownerName" placeholder={t.vehicles.ownerName} value={ownerName} onChange={(e) => setOwnerName(e.target.value)} required />
            <input name="ownerContact" placeholder={t.vehicles.contact} value={ownerContact} onChange={(e) => setOwnerContact(e.target.value)} />
            <input name="ownerAddress" placeholder={t.vehicles.address} value={ownerAddress} onChange={(e) => setOwnerAddress(e.target.value)} style={{ flex: 1, minWidth: 180 }} />
          </div>
          <div className="row">
            <input name="plate" placeholder={t.vehicles.plate} value={plate} onChange={(e) => setPlate(e.target.value)} required />
            <input name="brand" placeholder={t.vehicles.brand} value={brand} onChange={(e) => setBrand(e.target.value)} />
            <input name="type" placeholder={t.vehicles.vehicleType} value={type} onChange={(e) => setType(e.target.value)} />
            <input name="color" placeholder={t.vehicles.color} value={color} onChange={(e) => setColor(e.target.value)} />
          </div>
          <div className="row">
            <textarea name="concern" placeholder={t.vehicles.concern} value={concern} onChange={(e) => setConcern(e.target.value)} rows={2} style={{ flex: 1 }} />
            <button type="submit" className="btn-primary" disabled={busy}>{t.vehicles.createRecord}</button>
            <button type="button" disabled={busy} onClick={() => setShowForm(false)}>{t.common.cancel}</button>
          </div>
        </form>
      </section>
      ) : null}

      {tab === "overview" ? (
        <section className="section">
          <h2 style={{ marginTop: 0 }}>{t.vehicles.overviewTitle}</h2>
          <div className="grid-cards" style={{ marginBottom: "1.25rem" }}>
            {Object.values(ServiceStatus).map((s) => (
              <div key={s} className="section" style={{ margin: 0 }}>
                <div className="muted">{t.status.service[s]}</div>
                <h2 style={{ margin: "0.25rem 0 0" }}>{statusCounts[s] ?? 0}</h2>
              </div>
            ))}
          </div>
          <div className="section" style={{ marginBottom: 0 }}>
            <div className="row" style={{ justifyContent: "space-between" }}>
              <span className="muted">{t.vehicles.lotOccupied}</span>
              <strong>{occupied} / {lotCapacity}</strong>
            </div>
            <div
              style={{ height: 10, borderRadius: 999, background: "var(--color-border-row)", marginTop: "0.5rem", overflow: "hidden" }}
              role="progressbar"
              aria-valuenow={occupied}
              aria-valuemin={0}
              aria-valuemax={lotCapacity}
            >
              <div
                style={{
                  width: `${capacityPct}%`,
                  height: "100%",
                  background: occupied >= lotCapacity ? "var(--color-danger)" : "var(--color-primary)",
                }}
              />
            </div>
            <div className="muted" style={{ marginTop: "0.35rem" }}>
              {t.vehicles.lotFree}: {Math.max(0, lotCapacity - occupied)}
            </div>
          </div>
        </section>
      ) : null}

      {tab === "records" ? (
      <section className="section">
        <div className="row" style={{ justifyContent: "space-between", marginBottom: "0.75rem" }}>
          <h2 style={{ margin: 0 }}>{t.vehicles.listTitle(initialRecords.length)}</h2>
          {canBulkStatus ? (
          <div className="row">
            <select name="bulkStatus" aria-label={t.vehicles.statusFilter} value={bulkStatus} onChange={(e) => setBulkStatus(e.target.value as ServiceStatus)}>
              <option value="" disabled>{t.vehicles.selectStatus}</option>
              {Object.values(ServiceStatus).map((s) => (
                <option key={s} value={s}>{t.status.service[s]} ({s})</option>
              ))}
            </select>
            <button type="button" onClick={handleBulkStatus} disabled={busy || visibleSelected.size === 0}>
              {t.vehicles.setStatus(visibleSelected.size)}
            </button>
          </div>
          ) : null}
        </div>
        <table>
          <thead>
            <tr>
              <th style={{ width: 32 }}></th>
              <th>{t.vehicles.headers.date}</th>
              <th>{t.vehicles.headers.plate}</th>
              <th>{t.vehicles.headers.vehicle}</th>
              <th>{t.vehicles.headers.owner}</th>
              <th>{t.vehicles.headers.status}</th>
              <th>{t.vehicles.headers.actions}</th>
            </tr>
          </thead>
          <tbody>
            {initialRecords.length === 0 ? (
              <tr><td colSpan={7} className="muted">{t.vehicles.empty}</td></tr>
            ) : (
              initialRecords.map((r) => (
                <tr key={r.id}>
                  <td>
                    <input name="selected" type="checkbox" aria-label={t.vehicles.selectRecord(r.plate)} disabled={!canBulkStatus} checked={selected.has(r.id)} onChange={() => toggleOne(r.id)} />
                  </td>
                  <td>{formatDate(r.createdAt, undefined, t.locale)}</td>
                  <td><strong>{r.plate}</strong></td>
                  <td>{[r.brand, r.type, r.color].filter(Boolean).join(" ")}</td>
                  <td>
                    <span title={r.ownerName}>{r.ownerName.trim().split(/\s+/)[0]}</span>
                    {r.ownerContact ? <div className="muted">{r.ownerContact}</div> : null}
                  </td>
                  <td><span className={`badge badge-${r.status.toLowerCase()}`}>{t.status.service[r.status]} ({r.status})</span></td>
                  <td>
                    <div className="row">
                      <Link href={`/vehicles/${r.id}`} className="action-btn">{t.vehicles.open}</Link>
                      {canInvoice ? <Link href={`/invoices/new?serviceRecordId=${r.id}`} className="action-btn">{t.vehicles.invoice}</Link> : null}
                      {canDelete ? <button type="button" className="action-btn action-btn-danger" disabled={busy} onClick={() => handleDelete(r.id)}>{t.vehicles.delete}</button> : null}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>
      ) : null}
    </div>
  );
}
