import Link from "next/link";
import { ServiceStatus } from "@prisma/client";
import { requirePageUser } from "@/lib/auth";
import { getServiceStatusCounts, listServiceRecords } from "@/services/vehicles.service";
import { VehiclesManager } from "@/components/vehicles-manager";
import { getDictionary } from "@/lib/i18n/locale";
import { db } from "@/lib/db";

export default async function VehiclesPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; q?: string; status?: string; tab?: string }>;
}) {
  const user = await requirePageUser();
  const t = await getDictionary();
  const params = await searchParams;
  const tab = params.tab === "records" ? "records" : "overview";
  const page = Math.max(1, Math.trunc(Number(params.page)) || 1);
  const q = params.q?.trim() || undefined;
  const status =
    params.status && Object.values(ServiceStatus).includes(params.status as ServiceStatus)
      ? (params.status as ServiceStatus)
      : undefined;

  const [result, statusCounts, settings] = await Promise.all([
    listServiceRecords(status, q, { page, pageSize: 25 }),
    getServiceStatusCounts(),
    db.shopSettings
      .findUnique({ where: { id: 1 }, select: { lotCapacity: true } })
      .catch(() => null),
  ]);
  const rows = result.items.map((r) => ({
    id: r.id,
    plate: r.vehicle.plate,
    brand: r.vehicle.brand,
    type: r.vehicle.type,
    color: r.vehicle.color,
    ownerName: r.vehicle.customer.name,
    ownerContact: r.vehicle.customer.contact,
    status: r.status,
    concern: r.concern,
    timelineCount: r._count.timeline,
    createdAt: r.createdAt.toISOString(),
  }));

  const totalPages = Math.max(1, Math.ceil(result.total / result.pageSize));
  const pagerHref = (p: number) => {
    const sp = new URLSearchParams();
    if (q) sp.set("q", q);
    if (status) sp.set("status", status);
    sp.set("tab", "records");
    sp.set("page", String(p));
    return `/vehicles?${sp.toString()}`;
  };

  return (
    <div>
      <VehiclesManager
        initialRecords={rows}
        role={user.role}
        tab={tab}
        statusCounts={statusCounts}
        lotCapacity={settings?.lotCapacity ?? 0}
      >
      {tab === "records" ? (
      <form method="GET" className="row" style={{ marginBottom: "1rem" }}>
        <input type="hidden" name="tab" value="records" />
        <label>
          <span className="muted">{t.common.search} </span>
          <input type="search" name="q" defaultValue={q ?? ""} placeholder={t.vehicles.searchPlaceholder} />
        </label>
        <label>
          <span className="muted">{t.vehicles.statusFilter} </span>
          <select name="status" defaultValue={status ?? ""}>
            <option value="">{t.common.all}</option>
            {Object.values(ServiceStatus).map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </label>
        <button type="submit">{t.common.search}</button>
      </form>
      ) : null}
      </VehiclesManager>
      {tab === "records" && totalPages > 1 ? (
        <div className="row" style={{ marginTop: "0.75rem" }}>
          {page > 1 ? <Link href={pagerHref(page - 1)}>&larr; {t.common.previous}</Link> : null}
          <span className="muted">
            {t.common.pageInfo(page, totalPages, result.total)}
          </span>
          {page < totalPages ? <Link href={pagerHref(page + 1)}>{t.common.next} &rarr;</Link> : null}
        </div>
      ) : null}
    </div>
  );
}
