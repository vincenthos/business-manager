"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { InvoiceStatus } from "@prisma/client";
import { transitionInvoiceStatusAction } from "@/lib/actions/invoice.actions";
import { useLocale } from "@/lib/i18n/context";

/** Quick "Mark Paid" row action for issued invoices in the invoice list. */
export function InvoicePaidButton({ id, invoiceNumber }: { id: string; invoiceNumber: string }) {
  const router = useRouter();
  const { t } = useLocale();
  const [busy, setBusy] = useState(false);

  async function handlePaid() {
    if (!confirm(t.invoiceActions.paidConfirm(invoiceNumber))) return;
    setBusy(true);
    const res = await transitionInvoiceStatusAction(id, InvoiceStatus.PAID);
    setBusy(false);
    if (!res.ok) {
      window.alert(res.error || t.invoiceActions.statusFailed);
      return;
    }
    router.refresh();
  }

  return (
    <button
      type="button"
      className="action-btn action-btn-success"
      disabled={busy}
      onClick={handlePaid}
    >
      {t.invoiceActions.markPaid}
    </button>
  );
}
