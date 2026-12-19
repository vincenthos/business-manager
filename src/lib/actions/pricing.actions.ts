"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { getErrorMessage } from "@/lib/errors";
import { standardPriceSchema } from "@/lib/validation/schemas";
import {
  createStandardPrice,
  deleteStandardPrice,
  updateStandardPrice,
} from "@/services/pricing.service";
import type { ActionResult } from "@/lib/actions/stock.actions";

export async function createPriceAction(input: unknown): Promise<ActionResult> {
  try {
    const user = await requireAdmin();
    const parsed = standardPriceSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message || "Invalid pricing item." };
    }
    await createStandardPrice(parsed.data, user.id);
    revalidatePath("/pricing");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: getErrorMessage(err) };
  }
}

export async function updatePriceAction(id: string, input: unknown): Promise<ActionResult> {
  try {
    const user = await requireAdmin();
    const parsed = standardPriceSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message || "Invalid pricing item." };
    }
    await updateStandardPrice(id, parsed.data, user.id);
    revalidatePath("/pricing");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: getErrorMessage(err) };
  }
}

export async function deletePriceAction(id: string): Promise<ActionResult> {
  try {
    const user = await requireAdmin();
    await deleteStandardPrice(id, user.id);
    revalidatePath("/pricing");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: getErrorMessage(err) };
  }
}
