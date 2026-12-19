"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { getErrorMessage } from "@/lib/errors";
import { expenseSchema } from "@/lib/validation/schemas";
import { createExpense, deleteExpense } from "@/services/finance.service";
import type { ActionResult } from "@/lib/actions/stock.actions";

export async function createExpenseAction(input: unknown): Promise<ActionResult> {
  try {
    const user = await requireAdmin();
    const parsed = expenseSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message || "Invalid expense data." };
    }
    await createExpense(parsed.data, user.id);
    revalidatePath("/finance");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: getErrorMessage(err) };
  }
}

export async function deleteExpenseAction(id: string): Promise<ActionResult> {
  try {
    const user = await requireAdmin();
    await deleteExpense(id, user.id);
    revalidatePath("/finance");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: getErrorMessage(err) };
  }
}
