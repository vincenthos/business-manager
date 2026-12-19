"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { InvoiceStatus } from "@prisma/client";
import {
  deleteDraftInvoiceAction,
  transitionInvoiceStatusAction,
} from "@/lib/actions/invoice.actions";

export function InvoiceActions({
  id,
  status,
}: {
  id: string;
  status: InvoiceStatus;
}) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function setStatus(target: InvoiceStatus) {
    setError("");
    setBusy(true);
    const res = await transitionInvoiceStatusAction(id, target);
    setBusy(false);
    if (!res.ok) setError(res.error || "Status update failed.");
    else router.refresh();
  }

  async function handleDelete() {
    if (!confirm("Delete this draft invoice?")) return;
    setError("");
    setBusy(true);
    const res = await deleteDraftInvoiceAction(id);
    setBusy(false);
    if (!res.ok) setError(res.error || "Delete failed.");
    else {
      router.push("/invoices");
      router.refresh();
    }
  }

  return (
    <div className="no-print" style={{ marginBottom: "1rem" }}>
      {error ? <p className="error">{error}</p> : null}
      <div className="row">
        <a href={`/api/invoices/${id}/pdf`} target="_blank" rel="noreferrer">
          <button type="button">Download PDF</button>
        </a>
        <button type="button" onClick={() => window.print()}>Print</button>
        {status === InvoiceStatus.DRAFT ? (
          <>
            <button type="button" disabled={busy} onClick={() => setStatus(InvoiceStatus.ISSUED)}>
              Issue Invoice
            </button>
            <button type="button" disabled={busy} onClick={handleDelete}>
              Delete Draft
            </button>
          </>
        ) : null}
        {status === InvoiceStatus.ISSUED ? (
          <button type="button" disabled={busy} onClick={() => setStatus(InvoiceStatus.PAID)}>
            Mark Paid
          </button>
        ) : null}
        {status !== InvoiceStatus.VOID ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              if (confirm("Void this invoice?")) void setStatus(InvoiceStatus.VOID);
            }}
          >
            Void
          </button>
        ) : null}
      </div>
    </div>
  );
}
