import { notFound } from "next/navigation";
import { InvoiceItemType, TimelineEntryType } from "@prisma/client";
import { requirePagePermission } from "@/lib/auth";
import { getServiceRecord } from "@/services/vehicles.service";
import { formatPlate, toDateInputValue } from "@/lib/format";
import { InvoiceEditor } from "@/components/invoice-editor";
import { getDictionary } from "@/lib/i18n/locale";

export default async function NewInvoicePage({
  searchParams,
}: {
  searchParams: Promise<{ serviceRecordId?: string }>;
}) {
  await requirePagePermission("invoice:manage");
  const t = await getDictionary();
  const { serviceRecordId } = await searchParams;
  const sr = serviceRecordId ? await getServiceRecord(serviceRecordId) : null;
  if (serviceRecordId && !sr) notFound();

  const initial = {
    serviceRecordId: sr?.id ?? null,
    date: toDateInputValue(new Date()),
    customerName: sr?.vehicle.customer.name ?? "",
    customerAddress: sr?.vehicle.customer.address ?? "",
    customerContact: sr?.vehicle.customer.contact ?? "",
    vehiclePlate: sr ? formatPlate(sr.vehicle.plate) : "",
    vehicleBrand: sr?.vehicle.brand ?? "",
    vehicleType: sr?.vehicle.type ?? "",
    vehicleColor: sr?.vehicle.color ?? "",
    notes: "",
    discount: 0,
    tax: 0,
    items:
      sr?.timeline.map((t) => ({
        type:
          t.type === TimelineEntryType.PART
            ? InvoiceItemType.PART
            : t.type === TimelineEntryType.CONSUMABLE || t.type === TimelineEntryType.OIL
              ? InvoiceItemType.CONSUMABLE
              : t.type === TimelineEntryType.OTHER
                ? InvoiceItemType.OTHER
                : InvoiceItemType.SERVICE,
        description: t.description,
        quantity: Number(t.quantity),
        unitPrice: Number(t.unitPrice),
        stockItemId: t.stockItemId,
        preDeducted:
          t.stockItemId != null &&
          (t.type === TimelineEntryType.PART ||
            t.type === TimelineEntryType.CONSUMABLE ||
            t.type === TimelineEntryType.OIL),
      })) ?? [],
  };

  return (
    <div>
      <h1>{t.invoices.newTitle}</h1>
      <InvoiceEditor initial={initial} />
    </div>
  );
}
