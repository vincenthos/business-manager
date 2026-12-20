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
import { formatDate, formatPlate, normalizePlate } from "@/lib/format";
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

export interface LookupData {
  customers: Array<{ id: string; name: string; contact: string; address: string }>;
  vehicles: Array<{
    plate: string;
    brand: string;
    type: string;
    color: string;
    ownerName: string;
    ownerContact: string;
    ownerAddress: string;
  }>;
}

export function VehiclesManager({
  initialRecords,
  role,
  lookup,
  children,
}: {
  initialRecords: VehicleRecordRow[];
  role: Role;
  lookup: LookupData;
  children?: ReactNode;
}) {
  const router = useRouter();
  const { t } = useLocale();
  const canBulkStatus = can(role, "record:bulk-status");
  const canInvoice = can(role, "invoice:manage");
  const canDelete = can(role, "record:delete");
  const [ownerName, setOwnerName] = useState("");
  const [ownerAddress, setOwnerAddress] = useState("");
  const [ownerContact, setOwnerContact] = useState("");
  const [plate, setPlate] = useState("");
  const [brand, setBrand] = useState("");
  const [type, setType] = useState("");
  const [color, setColor] = useState("");
  const [concern, setConcern] = useState("");
  const [odometer, setOdometer] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkStatus, setBulkStatus] = useState<ServiceStatus | "">("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [showForm, setShowForm] = useState(false);

  // Autocomplete from the customer/vehicle database: picking a known name or
  // plate fills in the rest of the fields.
  function onOwnerNameChange(value: string) {
    setOwnerName(value);
    const match = lookup.customers.find(
      (c) => c.name.toLowerCase() === value.trim().toLowerCase()
    );
    if (match) {
      setOwnerContact(match.contact);
      setOwnerAddress(match.address);
    }
  }

  function onPlateChange(value: string) {
    setPlate(value);
    const key = normalizePlate(value);
    if (!key) return;
    const match = lookup.vehicles.find((v) => normalizePlate(v.plate) === key);
    if (!match) return;
    setPlate(formatPlate(match.plate));
    setBrand(match.brand);
    setType(match.type);
    setColor(match.color);
    setOwnerName(match.ownerName);
    setOwnerContact(match.ownerContact);
    setOwnerAddress(match.ownerAddress);
  }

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
      odometer: odometer.trim() !== "" ? Number(odometer) : undefined,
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
    setOdometer("");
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

      {children}

      {error ? <p className="error" role="alert">{error}</p> : null}

      {showForm ? (
      <section className="section">
        <h2 style={{ marginTop: 0 }}>{t.vehicles.newRecord}</h2>
        <form onSubmit={onCreate} style={{ display: "grid", gap: "0.5rem" }}>
          <div className="row">
            <input name="ownerName" list="customer-names" placeholder={t.vehicles.ownerName} value={ownerName} onChange={(e) => onOwnerNameChange(e.target.value)} required />
            <input name="ownerContact" placeholder={t.vehicles.contact} value={ownerContact} onChange={(e) => setOwnerContact(e.target.value)} />
            <input name="ownerAddress" placeholder={t.vehicles.address} value={ownerAddress} onChange={(e) => setOwnerAddress(e.target.value)} style={{ flex: 1, minWidth: 180 }} />
          </div>
          <div className="row">
            <input name="plate" list="vehicle-plates" placeholder={t.vehicles.plate} value={plate} onChange={(e) => onPlateChange(e.target.value)} required />
            <input name="brand" placeholder={t.vehicles.brand} value={brand} onChange={(e) => setBrand(e.target.value)} />
            <input name="type" placeholder={t.vehicles.vehicleType} value={type} onChange={(e) => setType(e.target.value)} />
            <input name="color" placeholder={t.vehicles.color} value={color} onChange={(e) => setColor(e.target.value)} />
          </div>
          <datalist id="customer-names">
            {lookup.customers.map((c) => (
              <option key={c.id} value={c.name}>{c.contact}</option>
            ))}
          </datalist>
          <datalist id="vehicle-plates">
            {lookup.vehicles.map((v) => (
              <option key={v.plate} value={formatPlate(v.plate)}>{[v.brand, v.type].filter(Boolean).join(" ")}</option>
            ))}
          </datalist>
          <div className="row">
            <input name="odometer" type="number" min="0" step="1" placeholder={t.vehicles.odometer} value={odometer} onChange={(e) => setOdometer(e.target.value)} style={{ width: 140 }} />
            <textarea name="concern" placeholder={t.vehicles.concern} value={concern} onChange={(e) => setConcern(e.target.value)} rows={2} style={{ flex: 1 }} />
            <button type="submit" className="btn-primary" disabled={busy}>{t.vehicles.createRecord}</button>
            <button type="button" disabled={busy} onClick={() => setShowForm(false)}>{t.common.cancel}</button>
          </div>
        </form>
      </section>
      ) : null}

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
                  <td><strong>{formatPlate(r.plate)}</strong></td>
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
    </div>
  );
}
