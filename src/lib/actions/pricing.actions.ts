"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth";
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
    const actor = await requirePermission("pricing:manage");
    const parsed = standardPriceSchema.safeParse(input);
    if (!parsed.success) return validationActionError(parsed.error);
    await createStandardPrice(parsed.data, actor);
    revalidatePath("/services");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function updatePriceAction(id: string, input: unknown): Promise<ActionResult> {
  try {
    const actor = await requirePermission("pricing:manage");
    const parsed = standardPriceSchema.safeParse(input);
    if (!parsed.success) return validationActionError(parsed.error);
    await updateStandardPrice(id, parsed.data, actor);
    revalidatePath("/services");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function deletePriceAction(id: string): Promise<ActionResult> {
  try {
    const actor = await requirePermission("pricing:manage");
    await deleteStandardPrice(id, actor);
    revalidatePath("/services");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}
