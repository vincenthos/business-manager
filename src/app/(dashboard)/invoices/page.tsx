import Link from "next/link";
import { requirePageAdmin } from "@/lib/auth";
import { listInvoices } from "@/services/invoice.service";
import { formatDate, formatRupiah } from "@/lib/format";

export default async function InvoicesPage() {
  await requirePageAdmin();
  const invoices = await listInvoices();

  return (
    <div>
      <div className="row" style={{ justifyContent: "space-between", marginBottom: "1rem" }}>
        <h1 style={{ margin: 0 }}>Invoices</h1>
        <Link href="/invoices/new">
          <button type="button">+ New Invoice</button>
        </Link>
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
                  <td>{inv.status}</td>
                  <td>
                    <div className="row">
                      <Link href={`/invoices/${inv.id}`}>View</Link>
                      <a href={`/api/invoices/${inv.id}/pdf`} target="_blank" rel="noreferrer">PDF</a>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}
