"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/server/auth/session";
import { createFormSchema, formFieldInputSchema, formMetaSchema, formStatusSchema } from "@/lib/validation/form";
import { uuidSchema } from "@/lib/validation/quiz";
import {
  createForm,
  deleteForm,
  replaceFormFields,
  setFormStatus,
  updateFormMeta,
} from "@/server/services/form-service";

const fieldsPayloadSchema = z.array(formFieldInputSchema).min(1, "Add at least one question.").max(50, "Maximum 50 questions per form.");

export async function createFormAction(input: unknown) {
  const user = await requireUser();
  const parsed = createFormSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid input." };
  const res = await createForm(user.id, parsed.data);
  if (res.ok) revalidatePath("/forms");
  return res;
}

export async function updateFormMetaAction(formId: string, input: unknown) {
  const user = await requireUser();
  if (!uuidSchema.safeParse(formId).success) return { ok: false as const, error: "Invalid form." };
  const parsed = formMetaSchema.safeParse(input);
  if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid settings." };
  const res = await updateFormMeta(formId, user.id, parsed.data);
  if (res.ok) {
    revalidatePath("/forms");
    revalidatePath(`/forms/${formId}`);
  }
  return res;
}

export async function saveFormFieldsAction(formId: string, fields: unknown, confirmDeleteWithAnswers = false) {
  const user = await requireUser();
  if (!uuidSchema.safeParse(formId).success) return { ok: false as const, error: "Invalid form." };
  const parsed = fieldsPayloadSchema.safeParse(fields);
  if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0]?.message ?? "Invalid questions." };
  const res = await replaceFormFields(formId, user.id, parsed.data, confirmDeleteWithAnswers === true);
  if (res.ok) revalidatePath(`/forms/${formId}`);
  return res;
}

export async function setFormStatusAction(formId: string, status: unknown) {
  const user = await requireUser();
  if (!uuidSchema.safeParse(formId).success) return { ok: false as const, error: "Invalid form." };
  const parsed = formStatusSchema.safeParse(status);
  if (!parsed.success) return { ok: false as const, error: "Invalid status." };
  const res = await setFormStatus(formId, user.id, parsed.data);
  if (res.ok) {
    revalidatePath("/forms");
    revalidatePath(`/forms/${formId}`);
  }
  return res;
}

export async function deleteFormAction(formId: string) {
  const user = await requireUser();
  if (!uuidSchema.safeParse(formId).success) return { ok: false as const, error: "Invalid form." };
  const res = await deleteForm(formId, user.id);
  if (res.ok) revalidatePath("/forms");
  return res;
}
