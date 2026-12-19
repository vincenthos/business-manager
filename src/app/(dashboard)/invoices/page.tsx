import Link from "next/link";
import { InvoiceStatus } from "@prisma/client";
import { requirePagePermission } from "@/lib/auth";
import { listInvoices } from "@/services/invoice.service";
import { formatDate, formatRupiah } from "@/lib/format";
import { InvoicePaidButton } from "@/components/invoice-paid-button";
import { getDictionary } from "@/lib/i18n/locale";

export default async function InvoicesPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  await requirePagePermission("invoice:manage");
  const t = await getDictionary();
  const params = await searchParams;
  const page = Math.max(1, Math.trunc(Number(params.page)) || 1);
  const result = await listInvoices(undefined, { page, pageSize: 25 });
  const invoices = result.items;
  const totalPages = Math.max(1, Math.ceil(result.total / result.pageSize));

  return (
    <div>
      <div className="row" style={{ justifyContent: "space-between", marginBottom: "1rem" }}>
        <h1 style={{ margin: 0 }}>{t.invoices.title}</h1>
        <Link href="/invoices/new" className="button-link btn-primary">{t.invoices.newInvoice}</Link>
      </div>
      <section className="section">
        <table>
          <thead>
            <tr>
              <th>{t.invoices.headers.number}</th>
              <th>{t.invoices.headers.date}</th>
              <th>{t.invoices.headers.customer}</th>
              <th>{t.invoices.headers.plate}</th>
              <th>{t.invoices.headers.items}</th>
              <th>{t.invoices.headers.total}</th>
              <th>{t.invoices.headers.status}</th>
              <th>{t.invoices.headers.actions}</th>
            </tr>
          </thead>
          <tbody>
            {invoices.length === 0 ? (
              <tr><td colSpan={8} className="muted">{t.invoices.empty}</td></tr>
            ) : (
              invoices.map((inv) => (
                <tr key={inv.id}>
                  <td><strong>{inv.invoiceNumber}</strong></td>
                  <td>{formatDate(inv.date, undefined, t.locale)}</td>
                  <td>{inv.customerName}</td>
                  <td>{inv.vehiclePlate || "-"}</td>
                  <td>{inv._count.items}</td>
                  <td>{formatRupiah(inv.total, "IDR", t.locale)}</td>
                  <td><span className={`badge badge-${inv.status.toLowerCase()}`}>{t.status.invoice[inv.status]}</span></td>
                  <td>
                    <div className="row">
                      <Link href={`/invoices/${inv.id}`} className="action-btn">{t.invoices.view}</Link>
                      {inv.status === InvoiceStatus.DRAFT ? (
                        <Link href={`/invoices/${inv.id}/edit`} className="action-btn">{t.invoices.edit}</Link>
                      ) : null}
                      <a href={`/api/invoices/${inv.id}/pdf`} target="_blank" rel="noreferrer" className="action-btn">{t.invoices.pdf}</a>
                      {inv.status === InvoiceStatus.ISSUED ? (
                        <InvoicePaidButton id={inv.id} invoiceNumber={inv.invoiceNumber} />
                      ) : null}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        {totalPages > 1 ? (
          <div className="row" style={{ marginTop: "0.75rem" }}>
            {page > 1 ? <Link href={`/invoices?page=${page - 1}`}>&larr; {t.common.previous}</Link> : null}
            <span className="muted">
              {t.common.pageInfo(page, totalPages, result.total)}
            </span>
            {page < totalPages ? <Link href={`/invoices?page=${page + 1}`}>{t.common.next} &rarr;</Link> : null}
          </div>
        ) : null}
      </section>
    </div>
  );
}
