"use server";

import { revalidatePath } from "next/cache";
import { InvoiceStatus } from "@prisma/client";
import { requireAdmin } from "@/lib/auth";
import { getErrorMessage } from "@/lib/errors";
import { saveInvoiceSchema } from "@/lib/validation/schemas";
import {
  deleteDraftInvoice,
  saveInvoiceDraft,
  transitionInvoiceStatus,
} from "@/services/invoice.service";
import type { ActionResult } from "@/lib/actions/stock.actions";

export async function saveInvoiceDraftAction(
  input: unknown
): Promise<ActionResult<{ id: string; invoiceNumber: string }>> {
  try {
    const user = await requireAdmin();
    const parsed = saveInvoiceSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message || "Invalid invoice data." };
    }
    const invoice = await saveInvoiceDraft(parsed.data, user.id);
    revalidatePath("/invoices");
    revalidatePath(`/invoices/${invoice.id}`);
    return { ok: true, data: { id: invoice.id, invoiceNumber: invoice.invoiceNumber } };
  } catch (err) {
    return { ok: false, error: getErrorMessage(err) };
  }
}

export async function transitionInvoiceStatusAction(
  id: string,
  target: InvoiceStatus
): Promise<ActionResult> {
  try {
    const user = await requireAdmin();
    await transitionInvoiceStatus(id, target, user.id);
    revalidatePath("/invoices");
    revalidatePath(`/invoices/${id}`);
    revalidatePath("/finance");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: getErrorMessage(err) };
  }
}

export async function deleteDraftInvoiceAction(id: string): Promise<ActionResult> {
  try {
    const user = await requireAdmin();
    await deleteDraftInvoice(id, user.id);
    revalidatePath("/invoices");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: getErrorMessage(err) };
  }
}
