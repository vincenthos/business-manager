import Link from "next/link";
import { ServiceStatus } from "@prisma/client";
import { can } from "@/lib/permissions";
import { requirePageUser } from "@/lib/auth";
import { getServiceStatusCounts } from "@/services/vehicles.service";
import { getDictionary } from "@/lib/i18n/locale";
import { db } from "@/lib/db";

export default async function DashboardPage() {
  const user = await requirePageUser();
  const t = await getDictionary();
  const canInvoice = can(user.role, "invoice:manage");
  const canFinance = can(user.role, "finance:manage");
  const canAdmin = can(user.role, "users:manage");

  const [statusCounts, settings] = await Promise.all([
    getServiceStatusCounts(),
    db.shopSettings
      .findUnique({ where: { id: 1 }, select: { lotCapacity: true } })
      .catch(() => null),
  ]);
  const lotCapacity = settings?.lotCapacity ?? 0;
  // A car still occupies the lot until it is picked up.
  const occupied = statusCounts.OQ + statusCounts.IP + statusCounts.DN;
  const capacityPct =
    lotCapacity > 0 ? Math.min(100, Math.round((occupied / lotCapacity) * 100)) : 0;

  return (
    <div>
      <h1>{t.dashboard.title}</h1>

      <section className="section">
        <h2 style={{ marginTop: 0 }}>{t.dashboard.overviewTitle}</h2>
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
            <span className="muted">{t.dashboard.lotOccupied}</span>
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
            {t.dashboard.lotFree}: {Math.max(0, lotCapacity - occupied)}
          </div>
        </div>
      </section>

      <div className="grid-cards">
        <Link href="/vehicles" className="card">
          <h3>{t.dashboard.vehiclesTitle}</h3>
          <p className="muted">{t.dashboard.vehiclesDesc}</p>
        </Link>
        <Link href="/customers" className="card">
          <h3>{t.dashboard.customersTitle}</h3>
          <p className="muted">{t.dashboard.customersDesc}</p>
        </Link>
        <Link href="/stock" className="card">
          <h3>{t.dashboard.stockTitle}</h3>
          <p className="muted">{t.dashboard.stockDesc}</p>
        </Link>
        <Link href="/services" className="card">
          <h3>{t.dashboard.pricingTitle}</h3>
          <p className="muted">{t.dashboard.pricingDesc}</p>
        </Link>
        {canInvoice ? (
          <Link href="/invoices" className="card">
            <h3>{t.dashboard.invoicesTitle}</h3>
            <p className="muted">{t.dashboard.invoicesDesc}</p>
          </Link>
        ) : null}
        {canFinance ? (
          <Link href="/finance" className="card">
            <h3>{t.dashboard.financeTitle}</h3>
            <p className="muted">{t.dashboard.financeDesc}</p>
          </Link>
        ) : null}
        {canAdmin ? (
          <Link href="/admin" className="card">
            <h3>{t.dashboard.adminTitle}</h3>
            <p className="muted">{t.dashboard.adminDesc}</p>
          </Link>
        ) : null}
      </div>
    </div>
  );
}
