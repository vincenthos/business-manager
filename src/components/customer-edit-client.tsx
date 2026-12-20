"use client";

import { useState, FormEvent } from "react";
import { useRouter } from "next/navigation";
import { deleteCustomerAction, mergeCustomersAction, updateCustomerAction } from "@/lib/actions/customer.actions";
import { useLocale } from "@/lib/i18n/context";

export interface CustomerEditData {
  id: string;
  name: string;
  address: string;
  contact: string;
  email: string;
  notes: string;
}

export function CustomerEditClient({
  customer,
  canEdit,
  canDelete,
  mergeTargets,
}: {
  customer: CustomerEditData;
  canEdit: boolean;
  canDelete: boolean;
  mergeTargets: Array<{ id: string; name: string }>;
}) {
  const router = useRouter();
  const { t } = useLocale();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(customer.name);
  const [address, setAddress] = useState(customer.address);
  const [contact, setContact] = useState(customer.contact);
  const [email, setEmail] = useState(customer.email);
  const [notes, setNotes] = useState(customer.notes);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [mergeTargetId, setMergeTargetId] = useState("");

  function cancel() {
    setName(customer.name);
    setAddress(customer.address);
    setContact(customer.contact);
    setEmail(customer.email);
    setNotes(customer.notes);
    setEditing(false);
  }

  async function onSave(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const res = await updateCustomerAction(customer.id, { name, address, contact, email, notes });
    setBusy(false);
    if (!res.ok) {
      setError(res.error || t.customers.updateFailed);
      return;
    }
    setEditing(false);
    router.refresh();
  }

  async function onDelete() {
    if (!confirm(t.customers.deleteConfirm)) return;
    setError("");
    setBusy(true);
    const res = await deleteCustomerAction(customer.id);
    setBusy(false);
    if (!res.ok) {
      setError(res.error || t.customers.deleteFailed);
      return;
    }
    router.push("/customers");
  }

  async function onMerge() {
    const target = mergeTargets.find((m) => m.id === mergeTargetId);
    if (!target) return;
    if (!confirm(t.customers.mergeConfirm(customer.name, target.name))) return;
    setError("");
    setBusy(true);
    const res = await mergeCustomersAction(customer.id, target.id);
    setBusy(false);
    if (!res.ok) {
      setError(res.error || t.customers.mergeFailed);
      return;
    }
    router.push(`/customers/${target.id}`);
  }

  if (!canEdit && !canDelete) return null;

  return (
    <section className="section">
      {error ? <p className="error" role="alert">{error}</p> : null}
      {editing ? (
        <form onSubmit={onSave} style={{ display: "grid", gap: "0.5rem" }}>
          <div className="row">
            <input name="name" placeholder={t.vehicles.ownerName} value={name} onChange={(e) => setName(e.target.value)} required />
            <input name="contact" placeholder={t.vehicles.contact} value={contact} onChange={(e) => setContact(e.target.value)} />
            <input name="email" type="email" placeholder={t.customers.emailPlaceholder} value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="row">
            <input name="address" placeholder={t.vehicles.address} value={address} onChange={(e) => setAddress(e.target.value)} style={{ flex: 1, minWidth: 180 }} />
            <input name="notes" placeholder={t.customers.notesPlaceholder} value={notes} onChange={(e) => setNotes(e.target.value)} style={{ flex: 1, minWidth: 180 }} />
          </div>
          <div className="row">
            <button type="submit" className="btn-primary" disabled={busy}>{t.customers.save}</button>
            <button type="button" className="action-btn" disabled={busy} onClick={cancel}>{t.customers.cancel}</button>
          </div>
        </form>
      ) : (
        <div style={{ display: "grid", gap: "0.5rem" }}>
          <div className="row">
            {canEdit ? (
              <button type="button" className="action-btn" disabled={busy} onClick={() => setEditing(true)}>{t.customers.edit}</button>
            ) : null}
            {canDelete ? (
              <button type="button" className="action-btn action-btn-danger" disabled={busy} onClick={onDelete}>{t.customers.delete}</button>
            ) : null}
          </div>
          {canDelete && mergeTargets.length > 0 ? (
            <div className="row">
              <select aria-label={t.customers.mergeInto} value={mergeTargetId} onChange={(e) => setMergeTargetId(e.target.value)}>
                <option value="">{t.customers.mergeInto}</option>
                {mergeTargets.map((m) => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
              </select>
              <button type="button" className="action-btn" disabled={!mergeTargetId || busy} onClick={onMerge}>
                {t.customers.merge}
              </button>
            </div>
          ) : null}
        </div>
      )}
    </section>
  );
}
