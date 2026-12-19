"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { InvoiceStatus } from "@prisma/client";
import {
  deleteDraftInvoiceAction,
  transitionInvoiceStatusAction,
} from "@/lib/actions/invoice.actions";
import { useLocale } from "@/lib/i18n/context";

export function InvoiceActions({
  id,
  status,
}: {
  id: string;
  status: InvoiceStatus;
}) {
  const router = useRouter();
  const { t } = useLocale();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function setStatus(target: InvoiceStatus) {
    setError("");
    setBusy(true);
    const res = await transitionInvoiceStatusAction(id, target);
    setBusy(false);
    if (!res.ok) setError(res.error || t.invoiceActions.statusFailed);
    else router.refresh();
  }

  async function handleDelete() {
    if (!confirm(t.invoiceActions.deleteConfirm)) return;
    setError("");
    setBusy(true);
    const res = await deleteDraftInvoiceAction(id);
    setBusy(false);
    if (!res.ok) setError(res.error || t.invoiceActions.deleteFailed);
    else {
      router.push("/invoices");
      router.refresh();
    }
  }

  return (
    <div className="no-print" style={{ marginBottom: "1rem" }}>
      {error ? <p className="error" role="alert">{error}</p> : null}
      <div className="row">
        <a href={`/api/invoices/${id}/pdf`} target="_blank" rel="noreferrer" className="button-link">
          {t.invoiceActions.downloadPdf}
        </a>
        <button type="button" disabled={busy} onClick={() => window.print()}>{t.invoiceActions.print}</button>
        {status === InvoiceStatus.DRAFT ? (
          <Link href={`/invoices/${id}/edit`} className="button-link">{t.invoiceActions.editDraft}</Link>
        ) : null}
        {status === InvoiceStatus.DRAFT ? (
          <>
            <button type="button" className="btn-primary" disabled={busy} onClick={() => setStatus(InvoiceStatus.ISSUED)}>
              {t.invoiceActions.issue}
            </button>
            <button type="button" className="btn-danger" disabled={busy} onClick={handleDelete}>
              {t.invoiceActions.deleteDraft}
            </button>
          </>
        ) : null}
        {status === InvoiceStatus.ISSUED ? (
          <button type="button" className="btn-primary" disabled={busy} onClick={() => setStatus(InvoiceStatus.PAID)}>
            {t.invoiceActions.markPaid}
          </button>
        ) : null}
        {status === InvoiceStatus.DRAFT || status === InvoiceStatus.ISSUED ? (
          <button
            type="button"
            className="btn-danger"
            disabled={busy}
            onClick={() => {
              if (confirm(t.invoiceActions.voidConfirm)) void setStatus(InvoiceStatus.VOID);
            }}
          >
            {t.invoiceActions.void}
          </button>
        ) : null}
      </div>
    </div>
  );
}
