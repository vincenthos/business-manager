import Link from "next/link";
import { InvoiceStatus } from "@prisma/client";
import { requirePageAdmin } from "@/lib/auth";
import { listInvoices } from "@/services/invoice.service";
import { formatDate, formatRupiah } from "@/lib/format";

export default async function InvoicesPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  await requirePageAdmin();
  const params = await searchParams;
  const page = Math.max(1, Math.trunc(Number(params.page)) || 1);
  const result = await listInvoices(undefined, { page, pageSize: 25 });
  const invoices = result.items;
  const totalPages = Math.max(1, Math.ceil(result.total / result.pageSize));

  return (
    <div>
      <div className="row" style={{ justifyContent: "space-between", marginBottom: "1rem" }}>
        <h1 style={{ margin: 0 }}>Invoices</h1>
        <Link href="/invoices/new" className="button-link btn-primary">+ New Invoice</Link>
      </div>
      <section className="section">
        <table>
          <thead>
            <tr>
              <th>Number</th>
              <th>Date</th>
              <th>Customer</th>
              <th>Plate</th>
              <th>Items</th>
              <th>Total</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {invoices.length === 0 ? (
              <tr><td colSpan={8} className="muted">No invoices yet.</td></tr>
            ) : (
              invoices.map((inv) => (
                <tr key={inv.id}>
                  <td><strong>{inv.invoiceNumber}</strong></td>
                  <td>{formatDate(inv.date)}</td>
                  <td>{inv.customerName}</td>
                  <td>{inv.vehiclePlate || "-"}</td>
                  <td>{inv._count.items}</td>
                  <td>{formatRupiah(inv.total)}</td>
                  <td><span className={`badge badge-${inv.status.toLowerCase()}`}>{inv.status}</span></td>
                  <td>
                    <div className="row">
                      <Link href={`/invoices/${inv.id}`}>View</Link>
                      {inv.status === InvoiceStatus.DRAFT ? (
                        <Link href={`/invoices/${inv.id}/edit`}>Edit</Link>
                      ) : null}
                      <a href={`/api/invoices/${inv.id}/pdf`} target="_blank" rel="noreferrer">PDF</a>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        {totalPages > 1 ? (
          <div className="row" style={{ marginTop: "0.75rem" }}>
            {page > 1 ? <Link href={`/invoices?page=${page - 1}`}>&larr; Previous</Link> : null}
            <span className="muted">
              Page {page} of {totalPages} ({result.total} invoices)
            </span>
            {page < totalPages ? <Link href={`/invoices?page=${page + 1}`}>Next &rarr;</Link> : null}
          </div>
        ) : null}
      </section>
    </div>
  );
}
