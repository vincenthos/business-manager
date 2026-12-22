import Link from "next/link";
import { ServiceStatus } from "@prisma/client";
import { requirePageUser } from "@/lib/auth";
import { listLookupOptions, listServiceRecords } from "@/services/vehicles.service";
import { VehiclesManager } from "@/components/vehicles-manager";
import { getDictionary } from "@/lib/i18n/locale";

export default async function VehiclesPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; q?: string; status?: string }>;
}) {
  const user = await requirePageUser();
  const t = await getDictionary();
  const params = await searchParams;
  const page = Math.max(1, Math.trunc(Number(params.page)) || 1);
  const q = params.q?.trim() || undefined;
  const status =
    params.status && Object.values(ServiceStatus).includes(params.status as ServiceStatus)
      ? (params.status as ServiceStatus)
      : undefined;

  const [result, lookup] = await Promise.all([
    listServiceRecords(status, q, { page, pageSize: 25 }),
    listLookupOptions(),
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
    sp.set("page", String(p));
    return `/vehicles?${sp.toString()}`;
  };

  return (
    <div>
      <VehiclesManager initialRecords={rows} role={user.role} lookup={lookup}>
      <form method="GET" className="row" style={{ marginBottom: "1rem" }}>
        <label>
          <span className="muted">{t.common.search} </span>
          <input type="search" name="q" defaultValue={q ?? ""} placeholder={t.vehicles.searchPlaceholder} />
        </label>
        <label>
          <span className="muted">{t.vehicles.statusFilter} </span>
          <select name="status" defaultValue={status ?? ""}>
            <option value="">{t.common.all}</option>
            {Object.values(ServiceStatus).map((s) => (
              <option key={s} value={s}>{t.status.service[s]} ({s})</option>
            ))}
          </select>
        </label>
        <button type="submit">{t.common.search}</button>
      </form>
      </VehiclesManager>
      {totalPages > 1 ? (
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
