import { notFound, redirect } from "next/navigation";
import { InvoiceStatus } from "@prisma/client";
import { requirePageAdmin } from "@/lib/auth";
import { getInvoice } from "@/services/invoice.service";
import { toDateInputValue } from "@/lib/format";
import { InvoiceEditor } from "@/components/invoice-editor";
import { BackLink } from "@/components/back-link";
import { getDictionary } from "@/lib/i18n/locale";

export default async function EditInvoicePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePageAdmin();
  const t = await getDictionary();
  const { id } = await params;
  const invoice = await getInvoice(id);
  if (!invoice) notFound();
  if (invoice.status !== InvoiceStatus.DRAFT) redirect(`/invoices/${invoice.id}`);

  return (
    <div>
      <BackLink href={`/invoices/${invoice.id}`}>{t.invoices.backToInvoice}</BackLink>
      <h1>{t.invoices.editTitle(invoice.invoiceNumber)}</h1>
      <InvoiceEditor
        key={invoice.id}
        initial={{
          id: invoice.id,
          serviceRecordId: invoice.serviceRecordId,
          date: toDateInputValue(invoice.date),
          customerName: invoice.customerName,
          customerAddress: invoice.customerAddress,
          customerContact: invoice.customerContact,
          vehiclePlate: invoice.vehiclePlate,
          vehicleBrand: invoice.vehicleBrand,
          vehicleType: invoice.vehicleType,
          vehicleColor: invoice.vehicleColor,
          notes: invoice.notes,
          discount: Number(invoice.discount),
          tax: Number(invoice.tax),
          items: invoice.items.map((item) => ({
            type: item.type,
            description: item.description,
            quantity: item.quantity,
            unitPrice: Number(item.unitPrice),
            stockItemId: item.stockItemId,
          })),
        }}
      />
    </div>
  );
}
