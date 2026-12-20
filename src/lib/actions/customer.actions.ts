"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth";
import {
  getErrorCode,
  getErrorMessage,
  getErrorStatusCode,
  validationActionError,
} from "@/lib/errors";
import { customerSchema } from "@/lib/validation/schemas";
import { deleteCustomer, mergeCustomers, updateCustomer } from "@/services/customer.service";
import type { ActionResult } from "@/lib/actions/stock.actions";

function fail<T>(err: unknown): ActionResult<T> {
  return {
    ok: false,
    error: getErrorMessage(err),
    code: getErrorCode(err),
    statusCode: getErrorStatusCode(err),
  };
}

export async function updateCustomerAction(id: string, input: unknown): Promise<ActionResult> {
  try {
    const actor = await requirePermission("record:details");
    const parsed = customerSchema.safeParse(input);
    if (!parsed.success) return validationActionError(parsed.error);
    await updateCustomer(id, parsed.data, actor);
    revalidatePath("/customers");
    revalidatePath(`/customers/${id}`);
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function deleteCustomerAction(id: string): Promise<ActionResult<{ id: string }>> {
  try {
    const actor = await requirePermission("record:delete");
    await deleteCustomer(id, actor);
    revalidatePath("/customers");
    return { ok: true, data: { id } };
  } catch (err) {
    return fail(err);
  }
}

export async function mergeCustomersAction(sourceId: string, targetId: string): Promise<ActionResult> {
  try {
    const actor = await requirePermission("record:delete");
    await mergeCustomers(sourceId, targetId, actor);
    revalidatePath("/customers");
    revalidatePath(`/customers/${sourceId}`);
    revalidatePath(`/customers/${targetId}`);
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}