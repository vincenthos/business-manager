"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import {
  getErrorCode,
  getErrorMessage,
  getErrorStatusCode,
  validationActionError,
} from "@/lib/errors";
import { standardPriceSchema } from "@/lib/validation/schemas";
import {
  createStandardPrice,
  deleteStandardPrice,
  updateStandardPrice,
} from "@/services/pricing.service";
import type { ActionResult } from "@/lib/actions/stock.actions";

function fail<T>(err: unknown): ActionResult<T> {
  return {
    ok: false,
    error: getErrorMessage(err),
    code: getErrorCode(err),
    statusCode: getErrorStatusCode(err),
  };
}

export async function createPriceAction(input: unknown): Promise<ActionResult> {
  try {
    const actor = await requireAdmin();
    const parsed = standardPriceSchema.safeParse(input);
    if (!parsed.success) return validationActionError(parsed.error);
    await createStandardPrice(parsed.data, actor);
    revalidatePath("/pricing");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function updatePriceAction(id: string, input: unknown): Promise<ActionResult> {
  try {
    const actor = await requireAdmin();
    const parsed = standardPriceSchema.safeParse(input);
    if (!parsed.success) return validationActionError(parsed.error);
    await updateStandardPrice(id, parsed.data, actor);
    revalidatePath("/pricing");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function deletePriceAction(id: string): Promise<ActionResult> {
  try {
    const actor = await requireAdmin();
    await deleteStandardPrice(id, actor);
    revalidatePath("/pricing");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}
