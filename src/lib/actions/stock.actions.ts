"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { getErrorMessage } from "@/lib/errors";
import { stockAdjustSchema, stockItemSchema } from "@/lib/validation/schemas";
import {
  adjustStockItem,
  createStockItem,
  deleteStockItems,
  updateStockItem,
} from "@/services/stock.service";

export interface ActionResult<T = void> {
  ok: boolean;
  error?: string;
  data?: T;
}

export async function createStockAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  try {
    const user = await requireUser();
    const parsed = stockItemSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message || "Invalid stock data." };
    }
    const item = await createStockItem(parsed.data, user.id);
    revalidatePath("/stock");
    return { ok: true, data: { id: item.id } };
  } catch (err) {
    return { ok: false, error: getErrorMessage(err) };
  }
}

export async function updateStockAction(
  id: string,
  input: unknown
): Promise<ActionResult> {
  try {
    const user = await requireUser();
    const parsed = stockItemSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message || "Invalid stock data." };
    }
    await updateStockItem(id, parsed.data, user.id);
    revalidatePath("/stock");
    revalidatePath(`/stock/${id}`);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: getErrorMessage(err) };
  }
}

export async function adjustStockAction(input: unknown): Promise<ActionResult> {
  try {
    const user = await requireUser();
    const parsed = stockAdjustSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message || "Invalid adjustment." };
    }
    await adjustStockItem(parsed.data.stockItemId, parsed.data.delta, parsed.data.note, user.id);
    revalidatePath("/stock");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: getErrorMessage(err) };
  }
}

export async function deleteStockAction(ids: string[]): Promise<ActionResult> {
  try {
    const user = await requireUser();
    if (!ids.length) return { ok: false, error: "No items selected." };
    await deleteStockItems(ids, user.id);
    revalidatePath("/stock");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: getErrorMessage(err) };
  }
}
