"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { getErrorMessage } from "@/lib/errors";
import {
  bulkStatusSchema,
  createServiceRecordSchema,
  timelineEntrySchema,
  updateServiceRecordSchema,
} from "@/lib/validation/schemas";
import {
  addTimelineEntry,
  bulkUpdateServiceStatus,
  createServiceRecord,
  deleteServiceRecord,
  deleteTimelineEntry,
  updateServiceRecord,
} from "@/services/vehicles.service";
import type { ActionResult } from "@/lib/actions/stock.actions";

export async function createServiceRecordAction(
  input: unknown
): Promise<ActionResult<{ id: string }>> {
  try {
    const user = await requireUser();
    const parsed = createServiceRecordSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message || "Invalid vehicle record." };
    }
    const record = await createServiceRecord(parsed.data, user.id);
    revalidatePath("/vehicles");
    return { ok: true, data: { id: record.id } };
  } catch (err) {
    return { ok: false, error: getErrorMessage(err) };
  }
}

export async function updateServiceRecordAction(
  id: string,
  input: unknown
): Promise<ActionResult> {
  try {
    const user = await requireUser();
    const parsed = updateServiceRecordSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message || "Invalid update payload." };
    }
    await updateServiceRecord(id, parsed.data, user.id);
    revalidatePath("/vehicles");
    revalidatePath(`/vehicles/${id}`);
    return { ok: true };
  } catch (err) {
    return { ok: false, error: getErrorMessage(err) };
  }
}

export async function bulkUpdateStatusAction(input: unknown): Promise<ActionResult> {
  try {
    const user = await requireUser();
    const parsed = bulkStatusSchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message || "Invalid bulk update." };
    }
    await bulkUpdateServiceStatus(parsed.data.ids, parsed.data.status, user.id);
    revalidatePath("/vehicles");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: getErrorMessage(err) };
  }
}

export async function deleteServiceRecordAction(id: string): Promise<ActionResult> {
  try {
    const user = await requireUser();
    await deleteServiceRecord(id, user.id);
    revalidatePath("/vehicles");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: getErrorMessage(err) };
  }
}

export async function addTimelineEntryAction(input: unknown): Promise<ActionResult> {
  try {
    const user = await requireUser();
    const parsed = timelineEntrySchema.safeParse(input);
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message || "Invalid timeline entry." };
    }
    await addTimelineEntry(parsed.data, user.id);
    revalidatePath(`/vehicles/${parsed.data.serviceRecordId}`);
    revalidatePath("/vehicles");
    revalidatePath("/stock");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: getErrorMessage(err) };
  }
}

export async function deleteTimelineEntryAction(
  entryId: string,
  serviceRecordId: string
): Promise<ActionResult> {
  try {
    const user = await requireUser();
    await deleteTimelineEntry(entryId, user.id);
    revalidatePath(`/vehicles/${serviceRecordId}`);
    revalidatePath("/stock");
    return { ok: true };
  } catch (err) {
    return { ok: false, error: getErrorMessage(err) };
  }
}
