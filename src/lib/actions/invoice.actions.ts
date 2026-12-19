"use server";

import { revalidatePath } from "next/cache";
import { InvoiceStatus } from "@prisma/client";
import { requireAdmin } from "@/lib/auth";
import {
  getErrorCode,
  getErrorMessage,
  getErrorStatusCode,
  validationActionError,
} from "@/lib/errors";
import { saveInvoiceSchema } from "@/lib/validation/schemas";
import {
  deleteDraftInvoice,
  saveInvoiceDraft,
  transitionInvoiceStatus,
} from "@/services/invoice.service";
import type { ActionResult } from "@/lib/actions/stock.actions";

function fail<T>(err: unknown): ActionResult<T> {
  return {
    ok: false,
    error: getErrorMessage(err),
    code: getErrorCode(err),
    statusCode: getErrorStatusCode(err),
  };
}

export async function saveInvoiceDraftAction(
  input: unknown
): Promise<ActionResult<{ id: string; invoiceNumber: string }>> {
  try {
    const actor = await requireAdmin();
    const parsed = saveInvoiceSchema.safeParse(input);
    if (!parsed.success) return validationActionError(parsed.error);
    const invoice = await saveInvoiceDraft(parsed.data, actor);
    revalidatePath("/invoices");
    revalidatePath(`/invoices/${invoice.id}`);
    return { ok: true, data: { id: invoice.id, invoiceNumber: invoice.invoiceNumber } };
  } catch (err) {
    return fail(err);
  }
}

export async function transitionInvoiceStatusAction(
  id: string,
  target: InvoiceStatus
): Promise<ActionResult> {
  try {
    const actor = await requireAdmin();
    await transitionInvoiceStatus(id, target, actor);
    revalidatePath("/invoices");
    revalidatePath(`/invoices/${id}`);
    revalidatePath("/finance");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function deleteDraftInvoiceAction(id: string): Promise<ActionResult> {
  try {
    const actor = await requireAdmin();
    await deleteDraftInvoice(id, actor);
    revalidatePath("/invoices");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}
