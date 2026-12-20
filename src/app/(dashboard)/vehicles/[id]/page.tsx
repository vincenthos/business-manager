import Link from "next/link";
import { notFound } from "next/navigation";
import { can } from "@/lib/permissions";
import { formatPlate } from "@/lib/format";
import { requirePageUser } from "@/lib/auth";
import { getServiceRecord } from "@/services/vehicles.service";
import { listStockItems } from "@/services/stock.service";
import { listStandardPrices } from "@/services/pricing.service";
import { ServiceDetailClient } from "@/components/service-detail-client";
import { getDictionary } from "@/lib/i18n/locale";

export default async function ServiceRecordDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ edit?: string }>;
}) {
  const user = await requirePageUser();
  const t = await getDictionary();
  const { id } = await params;
  const { edit } = await searchParams;
  const [record, stock, services] = await Promise.all([
    getServiceRecord(id),
    listStockItems(undefined, { page: 1, pageSize: 200 }),
    listStandardPrices(false),
  ]);
  if (!record) notFound();

  return (
    <div>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <div>
          <h1 style={{ marginTop: "0.25rem" }}>
            {formatPlate(record.vehicle.plate)} &mdash; {record.vehicle.customer.name}
          </h1>
          <p className="muted">
            {[record.vehicle.brand, record.vehicle.type, record.vehicle.color].filter(Boolean).join(" ")}
            {record.vehicle.customer.contact ? ` | ${record.vehicle.customer.contact}` : ""}
            {record.odometer != null ? ` | ${record.odometer.toLocaleString(t.locale)} km` : ""}
          </p>
        </div>
        {can(user.role, "invoice:manage") ? (
          <Link href={`/invoices/new?serviceRecordId=${record.id}`}>{t.common.createInvoice}</Link>
        ) : null}
      </div>

      <ServiceDetailClient
        key={record.id}
        role={user.role}
        ownerId={record.vehicle.customer.id}
        ownerEditing={edit === "owner"}
        record={{
          id: record.id,
          status: record.status,
          concern: record.concern,
          findings: record.findings,
          handled: record.handled,
          ownerName: record.vehicle.customer.name,
          ownerAddress: record.vehicle.customer.address,
          ownerContact: record.vehicle.customer.contact,
          plate: formatPlate(record.vehicle.plate),
          brand: record.vehicle.brand,
          type: record.vehicle.type,
          color: record.vehicle.color,
          timeline: record.timeline.map((t) => ({
            id: t.id,
            type: t.type,
            description: t.description,
            minutes: t.minutes,
            quantity: Number(t.quantity),
            unitPrice: Number(t.unitPrice),
            stockItemName: t.stockItem?.name ?? null,
            stockItemUnit: t.stockItem?.unit ?? null,
            createdAt: t.createdAt.toISOString(),
          })),
        }}
        serviceOptions={services.map((s) => ({ id: s.id, name: s.name, price: Number(s.price) }))}
        stockOptions={stock.items.map((s) => ({
          id: s.id,
          name: s.name,
          quantity: Number(s.quantity),
          price: Number(s.price),
          kind: s.kind,
          unit: s.unit,
        }))}
      />
    </div>
  );
}
