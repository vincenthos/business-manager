import { notFound } from "next/navigation";
import { requirePageAdmin } from "@/lib/auth";
import { getInvoice } from "@/services/invoice.service";
import { formatDate, formatRupiah } from "@/lib/format";
import { InvoiceActions } from "@/components/invoice-actions";
import { BackLink } from "@/components/back-link";
import { getDictionary } from "@/lib/i18n/locale";

export default async function InvoiceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePageAdmin();
  const t = await getDictionary();
  const { id } = await params;
  const invoice = await getInvoice(id);
  if (!invoice) notFound();

  return (
    <div>
      <div className="no-print"><BackLink href="/invoices">{t.invoices.back}</BackLink></div>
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
            <div>{t.invoiceDetail.dateLabel} {formatDate(invoice.date, undefined, t.locale)}</div>
            <div>{t.invoiceDetail.statusLabel} <span className={`badge badge-${invoice.status.toLowerCase()}`}>{t.status.invoice[invoice.status]}</span></div>
          </div>
        </div>

        <hr style={{ margin: "1rem 0", border: 0, borderTop: "1px solid #d1d5db" }} />

        <div className="grid-cards" style={{ marginBottom: "1rem" }}>
          <div>
            <div className="muted">{t.invoiceDetail.customer}</div>
            <div><strong>{invoice.customerName}</strong></div>
            <div>{invoice.customerAddress}</div>
            <div>{invoice.customerContact}</div>
          </div>
          <div>
            <div className="muted">{t.invoiceDetail.vehicle}</div>
            <div><strong>{invoice.vehiclePlate || "-"}</strong></div>
            <div>{[invoice.vehicleBrand, invoice.vehicleType, invoice.vehicleColor].filter(Boolean).join(" ")}</div>
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th>{t.invoiceDetail.headers.type}</th>
              <th>{t.invoiceDetail.headers.description}</th>
              <th style={{ width: 80 }}>{t.invoiceDetail.headers.qty}</th>
              <th style={{ width: 140 }}>{t.invoiceDetail.headers.unitPrice}</th>
              <th style={{ width: 140 }}>{t.invoiceDetail.headers.total}</th>
            </tr>
          </thead>
          <tbody>
            {invoice.items.map((item) => (
              <tr key={item.id}>
                <td>{item.type}</td>
                <td>{item.description}</td>
                <td>{item.quantity}</td>
                <td>{formatRupiah(item.unitPrice, "IDR", t.locale)}</td>
                <td>{formatRupiah(item.total, "IDR", t.locale)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div style={{ marginTop: "1rem", marginLeft: "auto", maxWidth: 280, display: "grid", gap: "0.25rem" }}>
          <div className="row" style={{ justifyContent: "space-between" }}>
            <span>{t.invoiceDetail.subtotal}</span><span>{formatRupiah(invoice.subtotal, "IDR", t.locale)}</span>
          </div>
          {Number(invoice.discount) > 0 ? (
            <div className="row" style={{ justifyContent: "space-between" }}>
              <span>{t.invoiceDetail.discount}</span><span>-{formatRupiah(invoice.discount, "IDR", t.locale)}</span>
            </div>
          ) : null}
          {Number(invoice.tax) > 0 ? (
            <div className="row" style={{ justifyContent: "space-between" }}>
              <span>{t.invoiceDetail.taxFlat}</span><span>{formatRupiah(invoice.tax, "IDR", t.locale)}</span>
            </div>
          ) : null}
          <div className="row" style={{ justifyContent: "space-between", borderTop: "1px solid #111827", paddingTop: "0.4rem" }}>
            <strong>{t.invoiceDetail.total}</strong><strong>{formatRupiah(invoice.total, "IDR", t.locale)}</strong>
          </div>
        </div>

        {invoice.notes ? (
          <div style={{ marginTop: "1rem" }}>
            <div className="muted">{t.invoiceDetail.notes}</div>
            <p style={{ marginTop: "0.25rem" }}>{invoice.notes}</p>
          </div>
        ) : null}
      </section>
    </div>
  );
}
