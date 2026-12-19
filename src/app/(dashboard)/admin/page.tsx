import { requirePageAdmin } from "@/lib/auth";
import { getShopSettings, listAuditLogs, listUsers } from "@/services/admin.service";
import { AdminPanelClient } from "@/components/admin-panel-client";
import { BackLink } from "@/components/back-link";
import { getDictionary } from "@/lib/i18n/locale";

export default async function AdminPage() {
  const actor = await requirePageAdmin();
  const t = await getDictionary();
  const [users, settings, logs] = await Promise.all([
    listUsers(),
    getShopSettings(),
    listAuditLogs(100),
  ]);

  return (
    <div>
      <BackLink href="/">{t.system.backToDashboard}</BackLink>
      <h1>{t.admin.title}</h1>
      <AdminPanelClient
        key={settings.updatedAt.toISOString()}
        currentUserId={actor.id}
        users={users.map((u) => ({
          id: u.id,
          username: u.username,
          role: u.role,
          createdAt: u.createdAt.toISOString(),
        }))}
        settings={{
          name: settings.name,
          street: settings.street,
          city: settings.city,
          phone: settings.phone,
          timezone: settings.timezone,
          currency: settings.currency,
          laborCostPerMin: Number(settings.laborCostPerMin),
          itemMarkupPct: Number(settings.itemMarkupPct),
          invoicePrefix: settings.invoicePrefix,
        }}
        auditLogs={logs.map((l) => ({
          id: l.id,
          action: l.action,
          username: l.user?.username ?? null,
          entityType: l.entityType,
          entityId: l.entityId,
          ip: l.ip,
          createdAt: l.createdAt.toISOString(),
        }))}
      />
    </div>
  );
}
