"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";
import { getErrorMessage } from "@/lib/errors";
import { createUserSchema, shopSettingsSchema } from "@/lib/validation/schemas";
import { createUser, deleteUser, updateShopSettings } from "@/services/admin.service";
import type { ActionResult } from "@/lib/actions/stock.actions";

export async function createUserAction(input: unknown): Promise<ActionResult> {
  try {
    const actor = await requireAdmin();
    const parsed = createUserSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message || "Invalid user data." };
    }
    await createUser(parsed.data, actor.id);
    revalidatePath("/admin");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: getErrorMessage(err) };
  }
}

export async function deleteUserAction(targetId: string): Promise<ActionResult> {
  try {
    const actor = await requireAdmin();
    await deleteUser(targetId, actor.id);
    revalidatePath("/admin");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: getErrorMessage(err) };
  }
}

export async function updateShopSettingsAction(input: unknown): Promise<ActionResult> {
  try {
    const actor = await requireAdmin();
    const parsed = shopSettingsSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message || "Invalid shop settings." };
    }
    await updateShopSettings(parsed.data, actor.id);
    revalidatePath("/admin");
    revalidatePath("/invoices");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: getErrorMessage(err) };
  }
}
