"use server";

import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth";
import {
  getErrorCode,
  getErrorMessage,
  getErrorStatusCode,
  validationActionError,
} from "@/lib/errors";
import {
  stockAdjustSchema,
  stockDeleteSchema,
  stockItemSchema,
} from "@/lib/validation/schemas";
import {
  adjustStockItem,
  createStockItem,
  deleteStockItems,
  updateStockItem,
} from "@/services/stock.service";

export interface ActionResult<T = void> {
  ok: boolean;
  error?: string;
  code?: string;
  statusCode?: number;
  data?: T;
}

function fail<T>(err: unknown): ActionResult<T> {
  return {
    ok: false,
    error: getErrorMessage(err),
    code: getErrorCode(err),
    statusCode: getErrorStatusCode(err),
  };
}

export async function createStockAction(input: unknown): Promise<ActionResult<{ id: string }>> {
  try {
    const actor = await requirePermission("stock:create");
    const parsed = stockItemSchema.safeParse(input);
    if (!parsed.success) return validationActionError(parsed.error);
    const item = await createStockItem(parsed.data, actor);
    revalidatePath("/stock");
    return { ok: true, data: { id: item.id } };
  } catch (err) {
    return fail(err);
  }
}

export async function updateStockAction(
  id: string,
  input: unknown
): Promise<ActionResult> {
  try {
    const actor = await requirePermission("stock:manage");
    const parsed = stockItemSchema.safeParse(input);
    if (!parsed.success) return validationActionError(parsed.error);
    await updateStockItem(id, parsed.data, actor);
    revalidatePath("/stock");
    revalidatePath(`/stock/${id}`);
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function adjustStockAction(input: unknown): Promise<ActionResult> {
  try {
    const actor = await requirePermission("stock:manage");
    const parsed = stockAdjustSchema.safeParse(input);
    if (!parsed.success) return validationActionError(parsed.error);
    await adjustStockItem(parsed.data.stockItemId, parsed.data.delta, parsed.data.note, actor);
    revalidatePath("/stock");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function deleteStockAction(ids: string[]): Promise<ActionResult> {
  try {
    const actor = await requirePermission("stock:manage");
    const parsed = stockDeleteSchema.safeParse({ ids });
    if (!parsed.success) return validationActionError(parsed.error);
    await deleteStockItems(parsed.data.ids, actor);
    revalidatePath("/stock");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}
