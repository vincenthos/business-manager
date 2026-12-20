"use client";

import { useState, FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Role } from "@prisma/client";
import {
  createUserAction,
  deleteUserAction,
  updateShopSettingsAction,
  updateUserRoleAction,
} from "@/lib/actions/admin.actions";
import { formatDateTime } from "@/lib/format";
import { useLocale } from "@/lib/i18n/context";

export interface AdminUserRow {
  id: string;
  username: string;
  role: Role;
  createdAt: string;
  online: boolean;
}

export interface ShopSettingsData {
  name: string;
  street: string;
  city: string;
  phone: string;
  timezone: string;
  currency: string;
  laborCostPerMin: number;
  itemMarkupPct: number;
  invoicePrefix: string;
  lotCapacity: number;
}

export interface AuditRow {
  id: string;
  action: string;
  username: string | null;
  entityType: string | null;
  entityId: string | null;
  ip: string | null;
  createdAt: string;
}

export function AdminPanelClient({
  currentUserId,
  users,
  settings,
  auditLogs,
}: {
  currentUserId: string;
  users: AdminUserRow[];
  settings: ShopSettingsData;
  auditLogs: AuditRow[];
}) {
  const router = useRouter();
  const { t } = useLocale();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<Role>(Role.MECHANIC);
  const [shop, setShop] = useState<ShopSettingsData>(settings);
  const [laborCostStr, setLaborCostStr] = useState(String(settings.laborCostPerMin));
  const [markupStr, setMarkupStr] = useState(String(settings.itemMarkupPct));
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [showUserForm, setShowUserForm] = useState(false);

  async function onCreateUser(e: FormEvent) {
    e.preventDefault();
    setError("");
    setMessage("");
    setBusy(true);
    const res = await createUserAction({ username, password, role });
    setBusy(false);
    if (!res.ok) {
      setError(res.error || t.admin.createFailed);
      return;
    }
    setUsername("");
    setPassword("");
    setRole(Role.MECHANIC);
    setShowUserForm(false);
    setMessage(t.admin.userCreated);
    router.refresh();
  }

  async function onChangeRole(id: string, nextRole: Role) {
    setError("");
    setMessage("");
    setBusy(true);
    const res = await updateUserRoleAction(id, nextRole);
    setBusy(false);
    if (!res.ok) setError(res.error || t.admin.roleUpdateFailed);
    else {
      setMessage(t.admin.roleUpdated);
      router.refresh();
    }
  }

  async function onDeleteUser(id: string) {
    if (!confirm(t.admin.deleteUserConfirm)) return;
    setError("");
    setMessage("");
    setBusy(true);
    const res = await deleteUserAction(id);
    setBusy(false);
    if (!res.ok) setError(res.error || t.admin.deleteFailed);
    else {
      setMessage(t.admin.userDeleted);
      router.refresh();
    }
  }

  async function onSaveSettings(e: FormEvent) {
    e.preventDefault();
    setError("");
    setMessage("");
    setBusy(true);
    const res = await updateShopSettingsAction({ ...shop, laborCostPerMin: Number(laborCostStr) || 0, itemMarkupPct: Number(markupStr) || 0 });
    setBusy(false);
    if (!res.ok) setError(res.error || t.admin.settingsFailed);
    else {
      setMessage(t.admin.settingsSaved);
      router.refresh();
    }
  }

  return (
    <div>
      {error ? <p className="error" role="alert">{error}</p> : null}
      {message ? <p role="status" className="success">{message}</p> : null}

      <section className="section">
        <div className="row" style={{ justifyContent: "space-between", marginBottom: "0.75rem" }}>
          <h2 style={{ margin: 0 }}>{t.admin.users}</h2>
          <button type="button" className="btn-primary" disabled={busy} onClick={() => setShowUserForm((v) => !v)}>
            + {t.admin.newUserBtn}
          </button>
        </div>
        {showUserForm ? (
        <form onSubmit={onCreateUser} className="row" style={{ marginBottom: "0.75rem" }}>
          <input name="username" placeholder={t.admin.usernamePlaceholder} value={username} onChange={(e) => setUsername(e.target.value)} required />
          <input name="password" type="password" placeholder={t.admin.passwordPlaceholder} value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} />
          <select name="role" value={role} onChange={(e) => setRole(e.target.value as Role)}>
            {Object.values(Role).map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
          <button type="submit" className="btn-primary" disabled={busy}>{t.admin.addUser}</button>
          <button type="button" disabled={busy} onClick={() => setShowUserForm(false)}>{t.common.cancel}</button>
        </form>
        ) : null}
        <table>
          <thead>
            <tr>
              <th>{t.admin.headers.username}</th>
              <th>{t.admin.headers.role}</th>
              <th>{t.admin.headers.created}</th>
              <th>{t.admin.headers.actions}</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td>
                  <span
                    className={`online-dot${u.online ? " is-online" : ""}`}
                    role="img"
                    aria-label={u.online ? t.admin.online : t.admin.offline}
                    title={u.online ? t.admin.online : t.admin.offline}
                  />
                  {u.username} {u.id === currentUserId ? <span className="muted">{t.admin.you}</span> : null}
                </td>
                <td>
                  <select
                    name="role"
                    aria-label={t.admin.headers.role}
                    value={u.role}
                    disabled={busy}
                    onChange={(e) => onChangeRole(u.id, e.target.value as Role)}
                  >
                    {Object.values(Role).map((r) => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </td>
                <td>{formatDateTime(u.createdAt, undefined, t.locale)}</td>
                <td>
                  <button type="button" className="action-btn action-btn-danger" disabled={busy || u.id === currentUserId} onClick={() => onDeleteUser(u.id)}>
                    {t.admin.delete}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="section">
        <h2 style={{ marginTop: 0 }}>{t.admin.settingsTitle}</h2>
        <form onSubmit={onSaveSettings} style={{ display: "grid", gap: "0.5rem" }}>
          <div className="row">
            <input name="name" placeholder={t.admin.shopNamePlaceholder} value={shop.name} onChange={(e) => setShop({ ...shop, name: e.target.value })} required />
            <input name="phone" placeholder={t.admin.phonePlaceholder} value={shop.phone} onChange={(e) => setShop({ ...shop, phone: e.target.value })} />
            <input name="city" placeholder={t.admin.cityPlaceholder} value={shop.city} onChange={(e) => setShop({ ...shop, city: e.target.value })} />
            <input name="street" placeholder={t.admin.streetPlaceholder} value={shop.street} onChange={(e) => setShop({ ...shop, street: e.target.value })} style={{ flex: 1, minWidth: 180 }} />
          </div>
          <div className="row">
            <label>{t.admin.invoicePrefix} <input name="invoicePrefix" value={shop.invoicePrefix} onChange={(e) => setShop({ ...shop, invoicePrefix: e.target.value })} style={{ width: 90 }} /></label>
            <label>{t.admin.laborCostPerMin} <input name="laborCostStr" type="number" min="0" step="0.01" value={laborCostStr} onChange={(e) => setLaborCostStr(e.target.value)} style={{ width: 120 }} /></label>
            <label>{t.admin.itemMarkup} <input name="markupStr" type="number" min="0" step="0.01" value={markupStr} onChange={(e) => setMarkupStr(e.target.value)} style={{ width: 100 }} /></label>
            <label>{t.admin.timezone} <input name="timezone" value={shop.timezone} onChange={(e) => setShop({ ...shop, timezone: e.target.value })} style={{ width: 150 }} /></label>
            <label>{t.admin.currency} <input name="currency" value={shop.currency} onChange={(e) => setShop({ ...shop, currency: e.target.value })} style={{ width: 75 }} /></label>
            <label>{t.admin.lotCapacity} <input name="lotCapacity" type="number" min="0" step="1" value={shop.lotCapacity} onChange={(e) => setShop({ ...shop, lotCapacity: Number(e.target.value) || 0 })} style={{ width: 90 }} /></label>
          </div>
          <div>
            <button type="submit" className="btn-primary" disabled={busy}>{t.admin.saveSettings}</button>
          </div>
        </form>
      </section>

      <section className="section">
        <h2 style={{ marginTop: 0 }}>{t.admin.auditTitle}</h2>
        <table>
          <thead>
            <tr>
              <th>{t.admin.auditHeaders.time}</th>
              <th>{t.admin.auditHeaders.action}</th>
              <th>{t.admin.auditHeaders.user}</th>
              <th>{t.admin.auditHeaders.entity}</th>
              <th>{t.admin.auditHeaders.ip}</th>
            </tr>
          </thead>
          <tbody>
            {auditLogs.length === 0 ? (
              <tr><td colSpan={5} className="muted">{t.admin.emptyAudit}</td></tr>
            ) : (
              auditLogs.map((l) => (
                <tr key={l.id}>
                  <td>{formatDateTime(l.createdAt, undefined, t.locale)}</td>
                  <td>{l.action}</td>
                  <td>{l.username || "-"}</td>
                  <td>{[l.entityType, l.entityId].filter(Boolean).join(": ") || "-"}</td>
                  <td>{l.ip || "-"}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}
