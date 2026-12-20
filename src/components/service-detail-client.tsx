"use client";

import { useState, useEffect, FormEvent } from "react";
import { useRouter } from "next/navigation";
import { ServiceStatus, TimelineEntryType, type Role, type StockKind } from "@prisma/client";
import {
  addTimelineEntryAction,
  deleteTimelineEntryAction,
  updateServiceRecordAction,
  updateServiceRecordDetailsAction,
} from "@/lib/actions/vehicles.actions";
import { formatDateTime, formatPlate, formatQuantity, formatRupiah } from "@/lib/format";
import { useLocale } from "@/lib/i18n/context";
import { can } from "@/lib/permissions";

export interface ServiceDetailProps {
  record: {
    id: string;
    status: ServiceStatus;
    concern: string;
    findings: string;
    handled: string;
    ownerName: string;
    ownerAddress: string;
    ownerContact: string;
    plate: string;
    brand: string;
    type: string;
    color: string;
    timeline: Array<{
      id: string;
      type: TimelineEntryType;
      description: string;
      minutes: number | null;
      quantity: number;
      unitPrice: number;
      stockItemName: string | null;
      stockItemUnit: string | null;
      createdAt: string;
    }>;
  };
  stockOptions: Array<{ id: string; name: string; quantity: number; price: number; kind: StockKind; unit: string }>;
  serviceOptions: Array<{ id: string; name: string; price: number }>;
  role: Role;
}

// Mirror of SERVICE_TRANSITIONS in vehicles.service.ts (client cannot import the service).
const LEGAL_TRANSITIONS: Record<ServiceStatus, ServiceStatus[]> = {
  [ServiceStatus.OQ]: [ServiceStatus.IP],
  [ServiceStatus.IP]: [ServiceStatus.DN, ServiceStatus.OQ],
  [ServiceStatus.DN]: [ServiceStatus.PU, ServiceStatus.IP],
  [ServiceStatus.PU]: [],
};

// Keeps the owner/vehicle edit form open (with its draft) across re-renders,
// reloads and Fast Refresh; cleared when the edit is saved or cancelled.
const OWNER_DRAFT_KEY = "bm_owner_edit_draft";

interface OwnerDraft {
  ownerName: string;
  ownerAddress: string;
  ownerContact: string;
  brand: string;
  type: string;
  color: string;
}

export function ServiceDetailClient({ record, stockOptions, serviceOptions, role }: ServiceDetailProps) {
  const router = useRouter();
  const { t } = useLocale();
  const canWriteTimeline = can(role, "timeline:write");
  const canEditDetails = can(role, "record:details");
  const [status, setStatus] = useState<ServiceStatus>(record.status);
  const [concern, setConcern] = useState(record.concern);
  const [findings, setFindings] = useState(record.findings);
  const [handled, setHandled] = useState(record.handled);

  const [ownerName, setOwnerName] = useState(record.ownerName);
  const [ownerAddress, setOwnerAddress] = useState(record.ownerAddress);
  const [ownerContact, setOwnerContact] = useState(record.ownerContact);
  const [brand, setBrand] = useState(record.brand);
  const [vehicleType, setVehicleType] = useState(record.type);
  const [color, setColor] = useState(record.color);
  const [editingOwner, setEditingOwner] = useState(false);
  // Last saved values, used by Cancel; keeps the view stable without a page refresh.
  const [savedOwner, setSavedOwner] = useState({
    ownerName: record.ownerName,
    ownerAddress: record.ownerAddress,
    ownerContact: record.ownerContact,
    brand: record.brand,
    type: record.type,
    color: record.color,
  });

  // Reopen an in-progress edit after a remount/reload (e.g. Fast Refresh).
  useEffect(() => {
    const raw = sessionStorage.getItem(OWNER_DRAFT_KEY);
    if (!raw) return;
    try {
      const draft = JSON.parse(raw) as OwnerDraft;
      setOwnerName(draft.ownerName);
      setOwnerAddress(draft.ownerAddress);
      setOwnerContact(draft.ownerContact);
      setBrand(draft.brand);
      setVehicleType(draft.type);
      setColor(draft.color);
      setEditingOwner(true);
    } catch {
      sessionStorage.removeItem(OWNER_DRAFT_KEY);
    }
  }, []);

  // Persist the draft while editing and drop it once the edit ends.
  useEffect(() => {
    if (!editingOwner) {
      sessionStorage.removeItem(OWNER_DRAFT_KEY);
      return;
    }
    const draft: OwnerDraft = { ownerName, ownerAddress, ownerContact, brand, type: vehicleType, color };
    sessionStorage.setItem(OWNER_DRAFT_KEY, JSON.stringify(draft));
  }, [editingOwner, ownerName, ownerAddress, ownerContact, brand, vehicleType, color]);

  const [entryType, setEntryType] = useState<TimelineEntryType>(TimelineEntryType.SERVICE);
  const [serviceId, setServiceId] = useState("");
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
    if (!res.ok) setError(res.error || t.vehicleDetail.updateFailed);
    else router.refresh();
  }

  async function onSaveOwnerVehicle(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const res = await updateServiceRecordDetailsAction(record.id, {
      ownerName,
      ownerAddress,
      ownerContact,
      brand,
      type: vehicleType,
      color,
    });
    setBusy(false);
    if (!res.ok) setError(res.error || t.vehicleDetail.updateFailed);
    else {
      setSavedOwner({ ownerName, ownerAddress, ownerContact, brand, type: vehicleType, color });
      setEditingOwner(false);
    }
  }

  function cancelOwnerEdit() {
    setOwnerName(savedOwner.ownerName);
    setOwnerAddress(savedOwner.ownerAddress);
    setOwnerContact(savedOwner.ownerContact);
    setBrand(savedOwner.brand);
    setVehicleType(savedOwner.type);
    setColor(savedOwner.color);
    setEditingOwner(false);
  }

  async function onAddEntry(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const res = await addTimelineEntryAction({
      serviceRecordId: record.id,
      type: entryType,
      description,
      minutes: entryType === TimelineEntryType.SERVICE ? Number(minutes) : undefined,
      stockItemId:
        (entryType === TimelineEntryType.PART || entryType === TimelineEntryType.CONSUMABLE || entryType === TimelineEntryType.OIL) && stockItemId
          ? stockItemId
          : null,
      quantity: Number(quantity),
      unitPrice: Number(unitPrice),
    });
    setBusy(false);
    if (!res.ok) {
      setError(res.error || t.vehicleDetail.addFailed);
      return;
    }
    setDescription("");
    setMinutes("0");
    setServiceId("");
    setStockItemId("");
    setQuantity("1");
    setUnitPrice("0");
    router.refresh();
  }

  async function onDeleteEntry(entryId: string) {
    if (!confirm(t.vehicleDetail.deleteConfirm)) return;
    setError("");
    setBusy(true);
    const res = await deleteTimelineEntryAction(entryId, record.id);
    setBusy(false);
    if (!res.ok) setError(res.error || t.vehicleDetail.deleteFailed);
    else router.refresh();
  }

  return (
    <div>
      {error ? <p className="error" role="alert">{error}</p> : null}

      <section className="section">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <h2 style={{ marginTop: 0 }}>{t.vehicleDetail.ownerVehicle}</h2>
          {editingOwner ? (
            <button type="submit" form="owner-vehicle-form" className="action-btn" disabled={busy}>
              {t.vehicleDetail.save}
            </button>
          ) : canEditDetails ? (
            <button type="button" className="action-btn" disabled={busy} onClick={() => setEditingOwner(true)}>
              {t.vehicleDetail.edit}
            </button>
          ) : null}
        </div>
        {editingOwner ? (
          <form id="owner-vehicle-form" onSubmit={onSaveOwnerVehicle} style={{ display: "grid", gap: "0.5rem" }}>
            <div className="row">
              <input name="ownerName" placeholder={t.vehicles.ownerName} value={ownerName} onChange={(e) => setOwnerName(e.target.value)} required />
              <input name="ownerContact" placeholder={t.vehicles.contact} value={ownerContact} onChange={(e) => setOwnerContact(e.target.value)} />
              <input name="ownerAddress" placeholder={t.vehicles.address} value={ownerAddress} onChange={(e) => setOwnerAddress(e.target.value)} style={{ flex: 1, minWidth: 180 }} />
            </div>
            <div className="row">
              <input name="plate" value={formatPlate(record.plate)} disabled title={t.vehicleDetail.plateImmutable} />
              <input name="brand" placeholder={t.vehicles.brand} value={brand} onChange={(e) => setBrand(e.target.value)} />
              <input name="type" placeholder={t.vehicles.vehicleType} value={vehicleType} onChange={(e) => setVehicleType(e.target.value)} />
              <input name="color" placeholder={t.vehicles.color} value={color} onChange={(e) => setColor(e.target.value)} />
            </div>
            <div className="row">
              <button type="button" className="action-btn" disabled={busy} onClick={cancelOwnerEdit}>{t.vehicleDetail.cancel}</button>
            </div>
          </form>
        ) : (
          <div style={{ display: "grid", gap: "0.35rem" }}>
            <div>
              <strong>{ownerName}</strong>
              {ownerContact ? <span className="muted"> | {ownerContact}</span> : null}
            </div>
            {ownerAddress ? <div>{ownerAddress}</div> : null}
            <div>
              {formatPlate(record.plate)}
              {[brand, vehicleType, color].filter(Boolean).length
                ? ` | ${[brand, vehicleType, color].filter(Boolean).join(" ")}`
                : ""}
            </div>
          </div>
        )}
      </section>

      <section className="section">
        <h2 style={{ marginTop: 0 }}>Service Details</h2>
        <form onSubmit={onSaveDetails} style={{ display: "grid", gap: "0.5rem" }}>
          <label className="row">
            <span>{t.vehicleDetail.statusLabel}</span>
            <select name="status" value={status} onChange={(e) => setStatus(e.target.value as ServiceStatus)}>
              {([record.status, ...LEGAL_TRANSITIONS[record.status]]).filter((s, i, arr) => arr.indexOf(s) === i).map((s) => (
                <option key={s} value={s}>{t.status.service[s]} ({s})</option>
              ))}
            </select>
          </label>
          <textarea name="concern" placeholder={t.vehicleDetail.concernPlaceholder} value={concern} onChange={(e) => setConcern(e.target.value)} rows={2} />
          <textarea name="findings" placeholder={t.vehicleDetail.findingsPlaceholder} value={findings} onChange={(e) => setFindings(e.target.value)} rows={2} />
          <textarea name="handled" placeholder={t.vehicleDetail.handledPlaceholder} value={handled} onChange={(e) => setHandled(e.target.value)} rows={2} />
          <div>
            <button type="submit" className="btn-primary" disabled={busy}>{t.vehicleDetail.saveDetails}</button>
          </div>
        </form>
      </section>

      <section className="section">
        <h2 style={{ marginTop: 0 }}>{t.vehicleDetail.timeline}</h2>
        {canWriteTimeline ? (
        <form onSubmit={onAddEntry} className="row" style={{ marginBottom: "0.75rem" }}>
          <select name="entryType" value={entryType} onChange={(e) => setEntryType(e.target.value as TimelineEntryType)}>
            <option value={TimelineEntryType.SERVICE}>{t.vehicleDetail.labor}</option>
            <option value={TimelineEntryType.PART}>{t.vehicleDetail.part}</option>
            <option value={TimelineEntryType.OIL}>{t.vehicleDetail.oil}</option>
            <option value={TimelineEntryType.OTHER}>{t.vehicleDetail.other}</option>
          </select>
          {entryType === TimelineEntryType.PART || entryType === TimelineEntryType.OIL ? (
            <select name="stockItemId"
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
              <option value="">{t.vehicleDetail.pickStock}</option>
              {stockOptions
                .filter((s) => {
                  if (entryType === TimelineEntryType.PART) return s.kind === "PART";
                  if (entryType === TimelineEntryType.OIL) return s.kind === "OIL";
                  return s.kind === "CONSUMABLE";
                })
                .map((s) => (
                  <option key={s.id} value={s.id} disabled={s.quantity === 0}>
                    {s.name} (avail: {formatQuantity(s.quantity, s.unit)}){s.quantity === 0 ? t.vehicleDetail.outOfStock : ""}
                  </option>
                ))}
            </select>
          ) : null}
          {entryType === TimelineEntryType.SERVICE ? (
            <select
              name="serviceId"
              value={serviceId}
              onChange={(e) => {
                const id = e.target.value;
                setServiceId(id);
                const found = serviceOptions.find((s) => s.id === id);
                if (found) {
                  if (!description) setDescription(found.name);
                  setUnitPrice(String(found.price));
                }
              }}
            >
              <option value="">{t.vehicleDetail.pickService}</option>
              {serviceOptions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({formatRupiah(s.price, "IDR", t.locale)})
                </option>
              ))}
            </select>
          ) : null}
          <input name="description" placeholder={t.vehicleDetail.descriptionPlaceholder} value={description} onChange={(e) => setDescription(e.target.value)} required style={{ flex: 1, minWidth: 160 }} />
          {entryType === TimelineEntryType.PART || entryType === TimelineEntryType.OIL ? (
            <input name="quantity" type="number" min={entryType === TimelineEntryType.PART ? "1" : "0"} step={entryType === TimelineEntryType.PART ? "1" : "0.5"} placeholder="Qty" aria-label={t.vehicleDetail.qtyLabel} value={quantity} onChange={(e) => setQuantity(e.target.value)} style={{ width: 70 }} />
          ) : null}
          <input name="unitPrice" type="number" min={entryType === TimelineEntryType.OTHER || entryType === TimelineEntryType.SERVICE ? "0" : "0.01"} step="0.01" placeholder={t.vehicleDetail.unitPricePlaceholder} value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} style={{ width: 120 }} />
          <button type="submit" className="btn-primary" disabled={busy}>{t.vehicleDetail.addEntry}</button>
        </form>
        ) : null}

        <table>
          <thead>
            <tr>
              <th>{t.vehicleDetail.headers.time}</th>
              <th>{t.vehicleDetail.headers.type}</th>
              <th>{t.vehicleDetail.headers.description}</th>
              <th>{t.vehicleDetail.headers.qtyMin}</th>
              <th>{t.vehicleDetail.headers.unitPrice}</th>
              <th>{t.vehicleDetail.headers.actions}</th>
            </tr>
          </thead>
          <tbody>
            {record.timeline.length === 0 ? (
              <tr><td colSpan={6} className="muted">{t.vehicleDetail.empty}</td></tr>
            ) : (
              record.timeline.map((entry) => (
                <tr key={entry.id}>
                  <td>{formatDateTime(entry.createdAt, undefined, t.locale)}</td>
                  <td>{entry.type === TimelineEntryType.SERVICE ? t.vehicleDetail.labor : entry.type === TimelineEntryType.CONSUMABLE ? t.vehicleDetail.consumable : entry.type === TimelineEntryType.OIL ? t.vehicleDetail.oil : entry.type === TimelineEntryType.OTHER ? t.vehicleDetail.other : t.vehicleDetail.part}</td>
                  <td>
                    {entry.description}
                    {entry.stockItemName ? <div className="muted">{t.vehicleDetail.stockPrefix}{entry.stockItemName}</div> : null}
                  </td>
                  <td>{entry.type === TimelineEntryType.SERVICE ? (entry.minutes ? t.vehicleDetail.minutes(entry.minutes) : "-") : entry.type === TimelineEntryType.CONSUMABLE || entry.type === TimelineEntryType.OIL ? formatQuantity(entry.quantity, entry.stockItemUnit) : entry.type === TimelineEntryType.OTHER ? "-" : entry.quantity}</td>
                  <td>{formatRupiah(entry.unitPrice, "IDR", t.locale)}</td>
                  <td>{canWriteTimeline ? <button type="button" className="action-btn action-btn-danger" disabled={busy} onClick={() => onDeleteEntry(entry.id)}>{t.vehicles.delete}</button> : null}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}
