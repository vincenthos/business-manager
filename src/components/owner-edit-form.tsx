"use client";

import { useState, FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { updateServiceRecordDetailsAction } from "@/lib/actions/vehicles.actions";
import { formatPlate } from "@/lib/format";
import { useLocale } from "@/lib/i18n/context";

export interface OwnerEditInitial {
  id: string;
  plate: string;
  ownerName: string;
  ownerAddress: string;
  ownerContact: string;
  brand: string;
  type: string;
  color: string;
}

/** Dedicated page form for editing owner/vehicle details; the plate is immutable. */
export function OwnerEditForm({ initial }: { initial: OwnerEditInitial }) {
  const router = useRouter();
  const { t } = useLocale();
  const [ownerName, setOwnerName] = useState(initial.ownerName);
  const [ownerAddress, setOwnerAddress] = useState(initial.ownerAddress);
  const [ownerContact, setOwnerContact] = useState(initial.ownerContact);
  const [brand, setBrand] = useState(initial.brand);
  const [vehicleType, setVehicleType] = useState(initial.type);
  const [color, setColor] = useState(initial.color);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const res = await updateServiceRecordDetailsAction(initial.id, {
      ownerName,
      ownerAddress,
      ownerContact,
      brand,
      type: vehicleType,
      color,
    });
    setBusy(false);
    if (!res.ok) {
      setError(res.error || t.vehicleDetail.updateFailed);
      return;
    }
    router.push(`/vehicles/${initial.id}`);
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} style={{ display: "grid", gap: "0.5rem" }}>
      {error ? <p className="error" role="alert">{error}</p> : null}
      <div className="row">
        <input name="ownerName" placeholder={t.vehicles.ownerName} value={ownerName} onChange={(e) => setOwnerName(e.target.value)} required />
        <input name="ownerContact" placeholder={t.vehicles.contact} value={ownerContact} onChange={(e) => setOwnerContact(e.target.value)} />
        <input name="ownerAddress" placeholder={t.vehicles.address} value={ownerAddress} onChange={(e) => setOwnerAddress(e.target.value)} style={{ flex: 1, minWidth: 180 }} />
      </div>
      <div className="row">
        <input name="plate" value={formatPlate(initial.plate)} disabled title={t.vehicleDetail.plateImmutable} />
        <input name="brand" placeholder={t.vehicles.brand} value={brand} onChange={(e) => setBrand(e.target.value)} />
        <input name="type" placeholder={t.vehicles.vehicleType} value={vehicleType} onChange={(e) => setVehicleType(e.target.value)} />
        <input name="color" placeholder={t.vehicles.color} value={color} onChange={(e) => setColor(e.target.value)} />
      </div>
      <div className="row">
        <button type="submit" className="btn-primary" disabled={busy}>{t.vehicleDetail.save}</button>
        <Link href={`/vehicles/${initial.id}`} className="action-btn">{t.vehicleDetail.cancel}</Link>
      </div>
    </form>
  );
}
