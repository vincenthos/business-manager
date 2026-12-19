import Link from "next/link";
import { notFound } from "next/navigation";
import { InvoiceItemType, TimelineEntryType } from "@prisma/client";
import { requirePageAdmin } from "@/lib/auth";
import { getServiceRecord } from "@/services/vehicles.service";
import { toDateInputValue } from "@/lib/format";
import { InvoiceEditor } from "@/components/invoice-editor";

export default async function NewInvoicePage({
  searchParams,
}: {
  searchParams: Promise<{ serviceRecordId?: string }>;
}) {
  await requirePageAdmin();
  const { serviceRecordId } = await searchParams;
  const sr = serviceRecordId ? await getServiceRecord(serviceRecordId) : null;
  if (serviceRecordId && !sr) notFound();

  const initial = {
    serviceRecordId: sr?.id ?? null,
    date: toDateInputValue(new Date()),
    customerName: sr?.vehicle.customer.name ?? "",
    customerAddress: sr?.vehicle.customer.address ?? "",
    customerContact: sr?.vehicle.customer.contact ?? "",
    vehiclePlate: sr?.vehicle.plate ?? "",
    vehicleBrand: sr?.vehicle.brand ?? "",
    vehicleType: sr?.vehicle.type ?? "",
    vehicleColor: sr?.vehicle.color ?? "",
    notes: "",
    discount: 0,
    tax: 0,
    items:
      sr?.timeline.map((t) => ({
        type: t.type === TimelineEntryType.PART ? InvoiceItemType.PART : InvoiceItemType.LABOR,
        description: t.description,
        quantity: t.quantity,
        unitPrice: Number(t.unitPrice),
        stockItemId: t.stockItemId,
      })) ?? [],
  };

  return (
    <div>
      <p className="muted"><Link href="/invoices">&larr; Back to Invoices</Link></p>
      <h1>New Invoice</h1>
      <InvoiceEditor initial={initial} />
    </div>
  );
}
