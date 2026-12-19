"use server";

import { revalidatePath } from "next/cache";
import { Role } from "@prisma/client";
import { requirePermission } from "@/lib/auth";
import {
  getErrorCode,
  getErrorMessage,
  getErrorStatusCode,
  validationActionError,
} from "@/lib/errors";
import { createUserSchema, shopSettingsSchema, updateUserRoleSchema } from "@/lib/validation/schemas";
import { createUser, deleteUser, updateShopSettings, updateUserRole } from "@/services/admin.service";
import type { ActionResult } from "@/lib/actions/stock.actions";

function fail<T>(err: unknown): ActionResult<T> {
  return {
    ok: false,
    error: getErrorMessage(err),
    code: getErrorCode(err),
    statusCode: getErrorStatusCode(err),
  };
}

export async function createUserAction(input: unknown): Promise<ActionResult> {
  try {
    const actor = await requirePermission("users:manage");
    const parsed = createUserSchema.safeParse(input);
    if (!parsed.success) return validationActionError(parsed.error);
    await createUser(parsed.data, actor);
    revalidatePath("/admin");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function deleteUserAction(targetId: string): Promise<ActionResult> {
  try {
    const actor = await requirePermission("users:manage");
    await deleteUser(targetId, actor);
    revalidatePath("/admin");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function updateShopSettingsAction(input: unknown): Promise<ActionResult> {
  try {
    const actor = await requirePermission("settings:manage");
    const parsed = shopSettingsSchema.safeParse(input);
    if (!parsed.success) return validationActionError(parsed.error);
    await updateShopSettings(parsed.data, actor);
    revalidatePath("/admin");
    revalidatePath("/invoices");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function updateUserRoleAction(targetId: string, role: Role): Promise<ActionResult> {
  try {
    const actor = await requirePermission("users:manage");
    const parsed = updateUserRoleSchema.safeParse({ targetId, role });
    if (!parsed.success) return validationActionError(parsed.error);
    await updateUserRole(parsed.data.targetId, parsed.data.role, actor);
    revalidatePath("/admin");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}