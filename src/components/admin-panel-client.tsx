"use client";

import { useState, FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Role } from "@prisma/client";
import {
  createUserAction,
  deleteUserAction,
  updateShopSettingsAction,
} from "@/lib/actions/admin.actions";
import { formatDateTime } from "@/lib/format";

export interface AdminUserRow {
  id: string;
  username: string;
  role: Role;
  createdAt: string;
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
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<Role>(Role.USER);
  const [shop, setShop] = useState<ShopSettingsData>(settings);
  const [laborCostStr, setLaborCostStr] = useState(String(settings.laborCostPerMin));
  const [markupStr, setMarkupStr] = useState(String(settings.itemMarkupPct));
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function onCreateUser(e: FormEvent) {
    e.preventDefault();
    setError("");
    setMessage("");
    setBusy(true);
    const res = await createUserAction({ username, password, role });
    setBusy(false);
    if (!res.ok) {
      setError(res.error || "Failed to create user.");
      return;
    }
    setUsername("");
    setPassword("");
    setRole(Role.USER);
    setMessage("User created.");
    router.refresh();
  }

  async function onDeleteUser(id: string) {
    if (!confirm("Delete this user?")) return;
    setError("");
    setMessage("");
    setBusy(true);
    const res = await deleteUserAction(id);
    setBusy(false);
    if (!res.ok) setError(res.error || "Failed to delete user.");
    else {
      setMessage("User deleted.");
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
    if (!res.ok) setError(res.error || "Failed to save settings.");
    else {
      setMessage("Shop settings saved.");
      router.refresh();
    }
  }

  return (
    <div>
      {error ? <p className="error" role="alert">{error}</p> : null}
      {message ? <p role="status" className="success">{message}</p> : null}

      <section className="section">
        <h2 style={{ marginTop: 0 }}>Users</h2>
        <form onSubmit={onCreateUser} className="row" style={{ marginBottom: "0.75rem" }}>
          <input placeholder="Username" value={username} onChange={(e) => setUsername(e.target.value)} required />
          <input type="password" placeholder="Password (min 8 chars)" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={8} />
          <select value={role} onChange={(e) => setRole(e.target.value as Role)}>
            <option value={Role.USER}>USER</option>
            <option value={Role.ADMIN}>ADMIN</option>
          </select>
          <button type="submit" className="btn-primary" disabled={busy}>Add User</button>
        </form>
        <table>
          <thead>
            <tr>
              <th>Username</th>
              <th>Role</th>
              <th>Created</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td>{u.username} {u.id === currentUserId ? <span className="muted">(you)</span> : null}</td>
                <td><span className={`badge badge-${u.role.toLowerCase()}`}>{u.role}</span></td>
                <td>{formatDateTime(u.createdAt)}</td>
                <td>
                  <button type="button" className="btn-danger" disabled={busy || u.id === currentUserId} onClick={() => onDeleteUser(u.id)}>
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="section">
        <h2 style={{ marginTop: 0 }}>Shop &amp; Finance Settings</h2>
        <form onSubmit={onSaveSettings} style={{ display: "grid", gap: "0.5rem" }}>
          <div className="row">
            <input placeholder="Shop name" value={shop.name} onChange={(e) => setShop({ ...shop, name: e.target.value })} required />
            <input placeholder="Phone" value={shop.phone} onChange={(e) => setShop({ ...shop, phone: e.target.value })} />
            <input placeholder="City" value={shop.city} onChange={(e) => setShop({ ...shop, city: e.target.value })} />
            <input placeholder="Street" value={shop.street} onChange={(e) => setShop({ ...shop, street: e.target.value })} style={{ flex: 1, minWidth: 180 }} />
          </div>
          <div className="row">
            <label>Invoice Prefix: <input value={shop.invoicePrefix} onChange={(e) => setShop({ ...shop, invoicePrefix: e.target.value })} style={{ width: 90 }} /></label>
            <label>Labor Cost/Min: <input type="number" min="0" step="0.01" value={laborCostStr} onChange={(e) => setLaborCostStr(e.target.value)} style={{ width: 120 }} /></label>
            <label>Item Markup %: <input type="number" min="0" step="0.01" value={markupStr} onChange={(e) => setMarkupStr(e.target.value)} style={{ width: 100 }} /></label>
            <label>Timezone: <input value={shop.timezone} onChange={(e) => setShop({ ...shop, timezone: e.target.value })} style={{ width: 150 }} /></label>
            <label>Currency: <input value={shop.currency} onChange={(e) => setShop({ ...shop, currency: e.target.value })} style={{ width: 75 }} /></label>
          </div>
          <div>
            <button type="submit" className="btn-primary" disabled={busy}>Save Settings</button>
          </div>
        </form>
      </section>

      <section className="section">
        <h2 style={{ marginTop: 0 }}>Recent Audit Logs</h2>
        <table>
          <thead>
            <tr>
              <th>Time</th>
              <th>Action</th>
              <th>User</th>
              <th>Entity</th>
              <th>IP</th>
            </tr>
          </thead>
          <tbody>
            {auditLogs.length === 0 ? (
              <tr><td colSpan={5} className="muted">No audit events recorded yet.</td></tr>
            ) : (
              auditLogs.map((l) => (
                <tr key={l.id}>
                  <td>{formatDateTime(l.createdAt)}</td>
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
