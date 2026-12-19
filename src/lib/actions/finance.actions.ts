"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth";
import {
  getErrorCode,
  getErrorMessage,
  getErrorStatusCode,
  validationActionError,
} from "@/lib/errors";
import { expenseSchema } from "@/lib/validation/schemas";
import { createExpense, deleteExpense } from "@/services/finance.service";
import type { ActionResult } from "@/lib/actions/stock.actions";

function fail<T>(err: unknown): ActionResult<T> {
  return {
    ok: false,
    error: getErrorMessage(err),
    code: getErrorCode(err),
    statusCode: getErrorStatusCode(err),
  };
}

export async function createExpenseAction(input: unknown): Promise<ActionResult> {
  try {
    const actor = await requirePermission("finance:manage");
    const parsed = expenseSchema.safeParse(input);
    if (!parsed.success) return validationActionError(parsed.error);
    await createExpense(parsed.data, actor);
    revalidatePath("/finance");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function deleteExpenseAction(id: string): Promise<ActionResult> {
  try {
    const actor = await requirePermission("finance:manage");
    await deleteExpense(id, actor);
    revalidatePath("/finance");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}
