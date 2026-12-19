import Link from "next/link";
import { Role, ServiceStatus } from "@prisma/client";
import { requirePageUser } from "@/lib/auth";
import { listServiceRecords } from "@/services/vehicles.service";
import { VehiclesManager } from "@/components/vehicles-manager";

export default async function VehiclesPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string; q?: string; status?: string }>;
}) {
  const user = await requirePageUser();
  const params = await searchParams;
  const page = Math.max(1, Math.trunc(Number(params.page)) || 1);
  const q = params.q?.trim() || undefined;
  const status =
    params.status && Object.values(ServiceStatus).includes(params.status as ServiceStatus)
      ? (params.status as ServiceStatus)
      : undefined;

  const result = await listServiceRecords(status, q, { page, pageSize: 25 });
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
      <h1>Vehicles &amp; Service Records</h1>
      <form method="GET" className="row" style={{ marginBottom: "1rem" }}>
        <label>
          <span className="muted">Search </span>
          <input type="search" name="q" defaultValue={q ?? ""} placeholder="Plate, brand, owner, concern" />
        </label>
        <label>
          <span className="muted">Status </span>
          <select name="status" defaultValue={status ?? ""}>
            <option value="">All</option>
            {Object.values(ServiceStatus).map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
        </label>
        <button type="submit">Search</button>
      </form>
      <VehiclesManager initialRecords={rows} isAdmin={user.role === Role.ADMIN} />
      {totalPages > 1 ? (
        <div className="row" style={{ marginTop: "0.75rem" }}>
          {page > 1 ? <Link href={pagerHref(page - 1)}>&larr; Previous</Link> : null}
          <span className="muted">
            Page {page} of {totalPages} ({result.total} records)
          </span>
          {page < totalPages ? <Link href={pagerHref(page + 1)}>Next &rarr;</Link> : null}
        </div>
      ) : null}
    </div>
  );
}
