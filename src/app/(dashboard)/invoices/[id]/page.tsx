import Link from "next/link";
import { notFound } from "next/navigation";
import { requirePageAdmin } from "@/lib/auth";
import { getInvoice } from "@/services/invoice.service";
import { formatDate, formatRupiah } from "@/lib/format";
import { InvoiceActions } from "@/components/invoice-actions";

export default async function InvoiceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePageAdmin();
  const { id } = await params;
  const invoice = await getInvoice(id);
  if (!invoice) notFound();

  return (
    <div>
      <p className="muted no-print"><Link href="/invoices">&larr; Back to Invoices</Link></p>
      <InvoiceActions id={invoice.id} status={invoice.status} />

      <section className="section">
        <div className="row" style={{ justifyContent: "space-between", alignItems: "flex-start" }}>
          <div>
            <h1 style={{ margin: 0 }}>{invoice.shopName}</h1>
            <p className="muted" style={{ margin: 0 }}>
              {[invoice.shopStreet, invoice.shopCity, invoice.shopPhone].filter(Boolean).join(" | ")}
            </p>
          </div>
          <div style={{ textAlign: "right" }}>
            <h2 style={{ margin: 0 }}>{invoice.invoiceNumber}</h2>
            <div>Date: {formatDate(invoice.date)}</div>
            <div>Status: <span className={`badge badge-${invoice.status.toLowerCase()}`}>{invoice.status}</span></div>
          </div>
        </div>

        <hr style={{ margin: "1rem 0", border: 0, borderTop: "1px solid #d1d5db" }} />

        <div className="grid-cards" style={{ marginBottom: "1rem" }}>
          <div>
            <div className="muted">Customer</div>
            <div><strong>{invoice.customerName}</strong></div>
            <div>{invoice.customerAddress}</div>
            <div>{invoice.customerContact}</div>
          </div>
          <div>
            <div className="muted">Vehicle</div>
            <div><strong>{invoice.vehiclePlate || "-"}</strong></div>
            <div>{[invoice.vehicleBrand, invoice.vehicleType, invoice.vehicleColor].filter(Boolean).join(" ")}</div>
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th>Type</th>
              <th>Description</th>
              <th style={{ width: 80 }}>Qty</th>
              <th style={{ width: 140 }}>Unit Price</th>
              <th style={{ width: 140 }}>Total</th>
            </tr>
          </thead>
          <tbody>
            {invoice.items.map((item) => (
              <tr key={item.id}>
                <td>{item.type}</td>
                <td>{item.description}</td>
                <td>{item.quantity}</td>
                <td>{formatRupiah(item.unitPrice)}</td>
                <td>{formatRupiah(item.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div style={{ marginTop: "1rem", marginLeft: "auto", maxWidth: 280, display: "grid", gap: "0.25rem" }}>
          <div className="row" style={{ justifyContent: "space-between" }}>
            <span>Subtotal</span><span>{formatRupiah(invoice.subtotal)}</span>
          </div>
          {Number(invoice.discount) > 0 ? (
            <div className="row" style={{ justifyContent: "space-between" }}>
              <span>Discount</span><span>-{formatRupiah(invoice.discount)}</span>
            </div>
          ) : null}
          {Number(invoice.tax) > 0 ? (
            <div className="row" style={{ justifyContent: "space-between" }}>
              <span>Tax (flat)</span><span>{formatRupiah(invoice.tax)}</span>
            </div>
          ) : null}
          <div className="row" style={{ justifyContent: "space-between", borderTop: "1px solid #111827", paddingTop: "0.4rem" }}>
            <strong>Total</strong><strong>{formatRupiah(invoice.total)}</strong>
          </div>
        </div>

        {invoice.notes ? (
          <div style={{ marginTop: "1rem" }}>
            <div className="muted">Notes</div>
            <p style={{ marginTop: "0.25rem" }}>{invoice.notes}</p>
          </div>
        ) : null}
      </section>
    </div>
  );
}
