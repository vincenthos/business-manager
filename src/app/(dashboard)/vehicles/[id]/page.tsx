import Link from "next/link";
import { notFound } from "next/navigation";
import { Role } from "@prisma/client";
import { requirePageUser } from "@/lib/auth";
import { getServiceRecord } from "@/services/vehicles.service";
import { listStockItems } from "@/services/stock.service";
import { ServiceDetailClient } from "@/components/service-detail-client";

export default async function ServiceRecordDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requirePageUser();
  const { id } = await params;
  const [record, stock] = await Promise.all([
    getServiceRecord(id),
    listStockItems(undefined, { page: 1, pageSize: 200 }),
  ]);
  if (!record) notFound();

  return (
    <div>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <div>
          <p className="muted" style={{ margin: 0 }}>
            <Link href="/vehicles">&larr; Back to Vehicles</Link>
          </p>
          <h1 style={{ marginTop: "0.25rem" }}>
            {record.vehicle.plate} &mdash; {record.vehicle.customer.name}
          </h1>
          <p className="muted">
            {[record.vehicle.brand, record.vehicle.type, record.vehicle.color].filter(Boolean).join(" ")}
            {record.vehicle.customer.contact ? ` | ${record.vehicle.customer.contact}` : ""}
          </p>
        </div>
        {user.role === Role.ADMIN ? (
          <Link href={`/invoices/new?serviceRecordId=${record.id}`}>Create Invoice</Link>
        ) : null}
      </div>

      <ServiceDetailClient
        key={record.id}
        record={{
          id: record.id,
          status: record.status,
          concern: record.concern,
          findings: record.findings,
          handled: record.handled,
          timeline: record.timeline.map((t) => ({
            id: t.id,
            type: t.type,
            description: t.description,
            minutes: t.minutes,
            quantity: t.quantity,
            unitPrice: Number(t.unitPrice),
            stockItemName: t.stockItem?.name ?? null,
            createdAt: t.createdAt.toISOString(),
          })),
        }}
        stockOptions={stock.items.map((s) => ({
          id: s.id,
          name: s.name,
          quantity: s.quantity,
          price: Number(s.price),
        }))}
      />
    </div>
  );
}
