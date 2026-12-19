"use server";

import { revalidatePath } from "next/cache";
import { requirePermission, requireUser } from "@/lib/auth";
import {
  getErrorCode,
  getErrorMessage,
  getErrorStatusCode,
  validationActionError,
} from "@/lib/errors";
import {
  bulkStatusSchema,
  createServiceRecordSchema,
  timelineEntrySchema,
  updateServiceRecordDetailsSchema,
  updateServiceRecordSchema,
} from "@/lib/validation/schemas";
import {
  addTimelineEntry,
  bulkUpdateServiceStatus,
  createServiceRecord,
  deleteServiceRecord,
  deleteTimelineEntry,
  updateServiceRecord,
  updateServiceRecordDetails,
} from "@/services/vehicles.service";
import type { ActionResult } from "@/lib/actions/stock.actions";

function fail<T>(err: unknown): ActionResult<T> {
  return {
    ok: false,
    error: getErrorMessage(err),
    code: getErrorCode(err),
    statusCode: getErrorStatusCode(err),
  };
}

export async function createServiceRecordAction(
  input: unknown
): Promise<ActionResult<{ id: string }>> {
  try {
    const actor = await requireUser();
    const parsed = createServiceRecordSchema.safeParse(input);
    if (!parsed.success) return validationActionError(parsed.error);
    const record = await createServiceRecord(parsed.data, actor);
    revalidatePath("/vehicles");
    return { ok: true, data: { id: record.id } };
  } catch (err) {
    return fail(err);
  }
}

export async function updateServiceRecordAction(
  id: string,
  input: unknown
): Promise<ActionResult> {
  try {
    const actor = await requireUser();
    const parsed = updateServiceRecordSchema.safeParse(input);
    if (!parsed.success) return validationActionError(parsed.error);
    await updateServiceRecord(id, parsed.data, actor);
    revalidatePath("/vehicles");
    revalidatePath(`/vehicles/${id}`);
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function updateServiceRecordDetailsAction(
  id: string,
  input: unknown
): Promise<ActionResult> {
  try {
    const actor = await requireUser();
    const parsed = updateServiceRecordDetailsSchema.safeParse(input);
    if (!parsed.success) return validationActionError(parsed.error);
    await updateServiceRecordDetails(id, parsed.data, actor);
    revalidatePath("/vehicles");
    revalidatePath(`/vehicles/${id}`);
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}
export async function bulkUpdateStatusAction(input: unknown): Promise<ActionResult> {
  try {
    const actor = await requirePermission("record:bulk-status");
    const parsed = bulkStatusSchema.safeParse(input);
    if (!parsed.success) return validationActionError(parsed.error);
    await bulkUpdateServiceStatus(parsed.data.ids, parsed.data.status, actor);
    revalidatePath("/vehicles");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function deleteServiceRecordAction(id: string): Promise<ActionResult> {
  try {
    const actor = await requirePermission("record:delete");
    await deleteServiceRecord(id, actor);
    revalidatePath("/vehicles");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function addTimelineEntryAction(input: unknown): Promise<ActionResult> {
  try {
    const actor = await requireUser();
    const parsed = timelineEntrySchema.safeParse(input);
    if (!parsed.success) return validationActionError(parsed.error);
    await addTimelineEntry(parsed.data, actor);
    revalidatePath(`/vehicles/${parsed.data.serviceRecordId}`);
    revalidatePath("/vehicles");
    revalidatePath("/stock");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}

export async function deleteTimelineEntryAction(
  entryId: string,
  serviceRecordId: string
): Promise<ActionResult> {
  try {
    const actor = await requireUser();
    await deleteTimelineEntry(entryId, actor);
    revalidatePath(`/vehicles/${serviceRecordId}`);
    revalidatePath("/stock");
    return { ok: true };
  } catch (err) {
    return fail(err);
  }
}
