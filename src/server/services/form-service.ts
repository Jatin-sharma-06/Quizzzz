import "server-only";
import { createHash, randomBytes } from "node:crypto";
import ExcelJS from "exceljs";
import { createSupabaseAdminClient, createSupabaseServerClient } from "@/server/db/supabase-server";
import type {
  CleanAnswer,
  FieldType,
  FormFieldInput,
  FormKind,
  FormMetaInput,
  FormStatus,
  StoredFormField,
} from "@/lib/validation/form";

export type FormSummary = {
  id: string;
  title: string;
  description: string;
  kind: FormKind;
  shareCode: string;
  status: FormStatus;
  requireLogin: boolean;
  allowMultipleResponses: boolean;
  showResultsAfterSubmit: boolean;
  closesAt: string | null;
  responseCount: number;
  createdAt: string;
  updatedAt: string;
};

export type FormWithFields = FormSummary & { fields: StoredFormField[] };

export type FieldAggregation = {
  fieldId: string;
  label: string;
  fieldType: FieldType;
  totalAnswers: number;
  counts: Record<string, number>;
  averageRating?: number | null;
  textSamples: string[];
};

export type FormResults = {
  form: FormWithFields;
  aggregations: FieldAggregation[];
  responses: { id: string; submittedAt: string; userId: string | null; answers: Record<string, string | string[] | number> }[];
};

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // avoids confusing 0/O/1/I
function generateShareCode(len = 6): string {
  const bytes = randomBytes(len);
  let out = "";
  for (let i = 0; i < len; i++) out += CODE_CHARS[bytes[i] % CODE_CHARS.length];
  return out;
}

export function hashVoterToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function mapFormRow(row: Record<string, unknown>): FormSummary {
  return {
    id: String(row.id),
    title: String(row.title),
    description: String(row.description ?? ""),
    kind: row.kind === "form" ? "form" : "poll",
    shareCode: String(row.share_code),
    status: row.status === "open" ? "open" : row.status === "closed" ? "closed" : "draft",
    requireLogin: Boolean(row.require_login),
    allowMultipleResponses: Boolean(row.allow_multiple_responses),
    showResultsAfterSubmit: Boolean(row.show_results_after_submit),
    closesAt: row.closes_at ? String(row.closes_at) : null,
    responseCount: Number(row.response_count ?? 0),
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapFieldRow(row: Record<string, unknown>): StoredFormField {
  return {
    id: String(row.id),
    fieldOrder: Number(row.field_order ?? 0),
    fieldType: String(row.field_type) as FieldType,
    label: String(row.label),
    description: String(row.description ?? ""),
    required: Boolean(row.required),
    options: Array.isArray(row.options) ? row.options.map(String) : [],
  };
}

export function isFormExpired(form: Pick<FormSummary, "closesAt">): boolean {
  return Boolean(form.closesAt && new Date(form.closesAt).getTime() <= Date.now());
}

export async function listMyForms(creatorId: string): Promise<FormSummary[]> {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("forms")
    .select("*")
    .eq("creator_id", creatorId)
    .order("created_at", { ascending: false });
  return (data ?? []).map((r) => mapFormRow(r as Record<string, unknown>));
}

export async function getOwnedForm(formId: string, creatorId: string): Promise<FormWithFields | null> {
  const supabase = await createSupabaseServerClient();
  const { data: form } = await supabase
    .from("forms")
    .select("*")
    .eq("id", formId)
    .eq("creator_id", creatorId)
    .maybeSingle();
  if (!form) return null;

  const { data: fields } = await supabase
    .from("form_fields")
    .select("*")
    .eq("form_id", formId)
    .order("field_order", { ascending: true });

  return {
    ...mapFormRow(form as Record<string, unknown>),
    fields: (fields ?? []).map((f) => mapFieldRow(f as Record<string, unknown>)),
  };
}

export async function getPublicFormByCode(shareCode: string): Promise<FormWithFields | null> {
  const admin = createSupabaseAdminClient();
  const { data: form } = await admin
    .from("forms")
    .select("id,title,description,kind,share_code,status,require_login,allow_multiple_responses,show_results_after_submit,closes_at,response_count,created_at,updated_at")
    .eq("share_code", shareCode.toUpperCase())
    .maybeSingle();
  if (!form || form.status === "draft") return null;

  const { data: fields } = await admin
    .from("form_fields")
    .select("id,field_order,field_type,label,description,required,options")
    .eq("form_id", form.id)
    .order("field_order", { ascending: true });

  return {
    ...mapFormRow(form as Record<string, unknown>),
    fields: (fields ?? []).map((f) => mapFieldRow(f as Record<string, unknown>)),
  };
}

export async function createForm(
  creatorId: string,
  meta: FormMetaInput & { options?: string[] },
): Promise<{ ok: true; id: string; shareCode: string } | { ok: false; error: string }> {
  const supabase = await createSupabaseServerClient();
  const initialOptions =
    meta.options && meta.options.filter((o) => o.trim()).length >= 2
      ? meta.options.map((o) => o.trim()).filter(Boolean)
      : ["Option 1", "Option 2"];

  for (let attempt = 0; attempt < 5; attempt++) {
    const shareCode = generateShareCode(6);
    const { data, error } = await supabase
      .from("forms")
      .insert({
        creator_id: creatorId,
        title: meta.title,
        description: meta.description,
        kind: meta.kind,
        share_code: shareCode,
        status: "draft",
        require_login: meta.requireLogin,
        allow_multiple_responses: meta.allowMultipleResponses,
        show_results_after_submit: meta.showResultsAfterSubmit,
        closes_at: meta.closesAt,
      })
      .select("id,share_code")
      .single();

    if (!error && data) {
      // Seed the starter field with the host's poll options (or defaults for a form).
      const { error: fieldErr } = await supabase.from("form_fields").insert({
        form_id: data.id,
        field_order: 0,
        field_type: "single_choice",
        label: meta.kind === "poll" ? meta.title : "Your question",
        description: "",
        required: true,
        options: initialOptions,
      });
      if (fieldErr) console.error("[form-service] starter field error:", fieldErr.code, fieldErr.message);
      return { ok: true, id: data.id, shareCode: data.share_code };
    }
    if (error?.code !== "23505") {
      console.error("[form-service] createForm error:", error?.code, error?.message);
      if (error?.code === "42501") {
        return { ok: false, error: "Database permission missing for forms. Run migration 20260101000011_forms_grants.sql in Supabase SQL Editor." };
      }
      return { ok: false, error: error?.message || "Could not create form." };
    }
  }
  return { ok: false, error: "Could not generate a unique share code. Please try again." };
}

export async function updateFormMeta(
  formId: string,
  creatorId: string,
  meta: FormMetaInput,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase
    .from("forms")
    .update({
      title: meta.title,
      description: meta.description,
      kind: meta.kind,
      require_login: meta.requireLogin,
      allow_multiple_responses: meta.allowMultipleResponses,
      show_results_after_submit: meta.showResultsAfterSubmit,
      closes_at: meta.closesAt,
      updated_at: new Date().toISOString(),
    })
    .eq("id", formId)
    .eq("creator_id", creatorId);
  if (error) return { ok: false, error: "Could not update form settings." };
  return { ok: true };
}

export async function replaceFormFields(
  formId: string,
  creatorId: string,
  fields: FormFieldInput[],
  confirmDeleteWithAnswers = false,
): Promise<{ ok: true; fields: StoredFormField[] } | { ok: false; error: string; code?: "HAS_ANSWERS" }> {
  const owned = await getOwnedForm(formId, creatorId);
  if (!owned) return { ok: false, error: "Form not found." };

  const supabase = await createSupabaseServerClient();
  // Preserve existing field IDs where possible so historical responses stay attached.
  const keepIds = new Set(fields.map((f) => f.id).filter((id): id is string => Boolean(id)));
  const deleteIds = owned.fields.filter((f) => !keepIds.has(f.id)).map((f) => f.id);

  if (deleteIds.length > 0 && !confirmDeleteWithAnswers) {
    const { data: usedAnswers, error: ansErr } = await supabase
      .from("form_answers")
      .select("field_id")
      .in("field_id", deleteIds)
      .limit(1);
    if (ansErr) {
      console.error("[form-service] check form_answers error:", ansErr.code, ansErr.message);
      return { ok: false, error: "Could not verify existing responses before deleting questions." };
    }
    if (usedAnswers && usedAnswers.length > 0) {
      return {
        ok: false,
        code: "HAS_ANSWERS",
        error: "One or more removed questions already have responses. Confirm deletion to remove them and their answers.",
      };
    }
  }

  if (deleteIds.length > 0) {
    const { error: delErr } = await supabase.from("form_fields").delete().eq("form_id", formId).in("id", deleteIds);
    if (delErr) return { ok: false, error: "Could not remove old fields." };
  }

  const savedFields: StoredFormField[] = [];
  for (let i = 0; i < fields.length; i++) {
    const f = fields[i];
    const row = {
      form_id: formId,
      field_order: i,
      field_type: f.fieldType,
      label: f.label,
      description: f.description,
      required: f.required,
      options: f.fieldType === "single_choice" || f.fieldType === "multiple_choice" || f.fieldType === "dropdown" ? f.options : [],
    };
    if (f.id && owned.fields.some((existing) => existing.id === f.id)) {
      const { data, error } = await supabase
        .from("form_fields")
        .update(row)
        .eq("id", f.id)
        .eq("form_id", formId)
        .select("*")
        .single();
      if (error || !data) return { ok: false, error: "Could not update question." };
      savedFields.push(mapFieldRow(data as Record<string, unknown>));
    } else {
      const { data, error } = await supabase.from("form_fields").insert(row).select("*").single();
      if (error || !data) return { ok: false, error: "Could not save question." };
      savedFields.push(mapFieldRow(data as Record<string, unknown>));
    }
  }

  await supabase.from("forms").update({ updated_at: new Date().toISOString() }).eq("id", formId).eq("creator_id", creatorId);
  return { ok: true, fields: savedFields };
}

export async function setFormStatus(
  formId: string,
  creatorId: string,
  status: FormStatus,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("forms")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", formId)
    .eq("creator_id", creatorId)
    .select("id")
    .maybeSingle();
  if (error) return { ok: false, error: "Could not update status." };
  if (!data) return { ok: false, error: "Form not found." };
  return { ok: true };
}

export async function deleteForm(formId: string, creatorId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("forms")
    .delete()
    .eq("id", formId)
    .eq("creator_id", creatorId)
    .select("id")
    .maybeSingle();
  if (error) return { ok: false, error: "Could not delete form." };
  if (!data) return { ok: false, error: "Form not found." };
  return { ok: true };
}

export async function submitFormResponse(params: {
  formId: string;
  userId: string | null;
  voterHash: string | null;
  answers: CleanAnswer[];
}): Promise<{ ok: true; responseId: string } | { ok: false; code: "closed" | "login" | "duplicate" | "invalid" | "error"; error: string }> {
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin.rpc("submit_form_response", {
    p_form_id: params.formId,
    p_user_id: params.userId,
    p_voter_hash: params.voterHash,
    p_answers: params.answers,
  });

  if (error) {
    const msg = error.message ?? "";
    if (msg.includes("FORM_CLOSED") || msg.includes("FORM_NOT_FOUND")) {
      return { ok: false, code: "closed", error: "This form is no longer accepting responses." };
    }
    if (msg.includes("LOGIN_REQUIRED")) {
      return { ok: false, code: "login", error: "Please sign in to submit a response." };
    }
    if (msg.includes("ALREADY_SUBMITTED")) {
      return { ok: false, code: "duplicate", error: "You have already submitted a response to this form." };
    }
    if (msg.includes("INVALID_FIELD")) {
      return { ok: false, code: "invalid", error: "This form was updated. Please refresh and try again." };
    }
    console.error("[form-service] submit_form_response error:", msg);
    return { ok: false, code: "error", error: "Could not save your response. Please try again." };
  }
  return { ok: true, responseId: String(data) };
}

function buildAggregations(
  fields: StoredFormField[],
  answerRows: { field_id: string; value: unknown }[],
): FieldAggregation[] {
  const byField = new Map<string, unknown[]>();
  for (const row of answerRows) {
    const list = byField.get(row.field_id) ?? [];
    list.push(row.value);
    byField.set(row.field_id, list);
  }

  return fields.map((field) => {
    const vals = byField.get(field.id) ?? [];
    const counts: Record<string, number> = {};
    const textSamples: string[] = [];
    let ratingSum = 0;
    let ratingCount = 0;

    if (field.fieldType === "single_choice" || field.fieldType === "dropdown" || field.fieldType === "multiple_choice") {
      for (const opt of field.options) counts[opt] = 0;
      for (const v of vals) {
        if (Array.isArray(v)) {
          for (const item of v) {
            const key = String(item);
            counts[key] = (counts[key] ?? 0) + 1;
          }
        } else if (v != null) {
          const key = String(v);
          counts[key] = (counts[key] ?? 0) + 1;
        }
      }
    } else if (field.fieldType === "rating") {
      for (let r = 1; r <= 5; r++) counts[String(r)] = 0;
      for (const v of vals) {
        const n = Number(v);
        if (Number.isInteger(n) && n >= 1 && n <= 5) {
          counts[String(n)] = (counts[String(n)] ?? 0) + 1;
          ratingSum += n;
          ratingCount++;
        }
      }
    } else {
      for (const v of vals) {
        const s = String(v ?? "").trim();
        if (s && textSamples.length < 50) textSamples.push(s);
      }
    }

    return {
      fieldId: field.id,
      label: field.label,
      fieldType: field.fieldType,
      totalAnswers: vals.length,
      counts,
      averageRating: field.fieldType === "rating" && ratingCount > 0 ? Math.round((ratingSum / ratingCount) * 10) / 10 : null,
      textSamples,
    };
  });
}

/** Public aggregated poll/form results (no respondent identities or individual text dumps). */
export async function getPublicAggregations(formId: string, fields: StoredFormField[]): Promise<FieldAggregation[]> {
  const choiceOrRatingIds = fields
    .filter((f) => f.fieldType !== "short_text" && f.fieldType !== "long_text")
    .map((f) => f.id);
  if (choiceOrRatingIds.length === 0) return [];

  const admin = createSupabaseAdminClient();
  const { data: responses } = await admin.from("form_responses").select("id").eq("form_id", formId);
  const respIds = (responses ?? []).map((r) => r.id);
  if (respIds.length === 0) return buildAggregations(fields.filter((f) => choiceOrRatingIds.includes(f.id)), []);

  const { data: answers } = await admin
    .from("form_answers")
    .select("field_id,value")
    .in("response_id", respIds)
    .in("field_id", choiceOrRatingIds);

  return buildAggregations(
    fields.filter((f) => choiceOrRatingIds.includes(f.id)),
    (answers ?? []) as { field_id: string; value: unknown }[],
  );
}

/** Creator-only full results including individual responses. */
export async function getFormResults(formId: string, creatorId: string): Promise<FormResults | null> {
  const form = await getOwnedForm(formId, creatorId);
  if (!form) return null;

  const supabase = await createSupabaseServerClient();
  const { data: responseRows } = await supabase
    .from("form_responses")
    .select("id,user_id,submitted_at")
    .eq("form_id", formId)
    .order("submitted_at", { ascending: false })
    .limit(500);

  const ids = (responseRows ?? []).map((r) => r.id);
  let answerRows: { response_id: string; field_id: string; value: unknown }[] = [];
  if (ids.length > 0) {
    const { data } = await supabase.from("form_answers").select("response_id,field_id,value").in("response_id", ids);
    answerRows = (data ?? []) as { response_id: string; field_id: string; value: unknown }[];
  }

  const mapByResponse = new Map<string, Record<string, string | string[] | number>>();
  for (const a of answerRows) {
    const rec = mapByResponse.get(a.response_id) ?? {};
    rec[a.field_id] = a.value as string | string[] | number;
    mapByResponse.set(a.response_id, rec);
  }

  return {
    form,
    aggregations: buildAggregations(form.fields, answerRows),
    responses: (responseRows ?? []).map((r) => ({
      id: String(r.id),
      submittedAt: String(r.submitted_at),
      userId: r.user_id ? String(r.user_id) : null,
      answers: mapByResponse.get(r.id) ?? {},
    })),
  };
}

function safeSpreadsheetText(v: unknown): string {
  const raw = Array.isArray(v) ? v.join("; ") : String(v ?? "");
  // Guard against spreadsheet formula injection (=, +, -, @, \t, \r) — CWE-1236
  return /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
}

function csvCell(v: unknown): string {
  return `"${safeSpreadsheetText(v).replaceAll('"', '""')}"`;
}

export async function exportFormCsv(formId: string, creatorId: string): Promise<{ filename: string; body: string } | null> {
  const results = await getFormResults(formId, creatorId);
  if (!results) return null;
  const header = ["Submitted At", ...results.form.fields.map((f) => f.label)].map(csvCell).join(",");
  const lines = results.responses.map((r) =>
    [r.submittedAt, ...results.form.fields.map((f) => r.answers[f.id] ?? "")].map(csvCell).join(","),
  );
  // Leading UTF-8 BOM helps Excel render Unicode/non-ASCII text properly.
  return { filename: `form-${results.form.shareCode.toLowerCase()}-responses.csv`, body: "\uFEFF" + [header, ...lines].join("\r\n") };
}

export async function exportFormXlsx(formId: string, creatorId: string): Promise<{ filename: string; body: Buffer } | null> {
  const results = await getFormResults(formId, creatorId);
  if (!results) return null;
  const wb = new ExcelJS.Workbook();
  const sheet = wb.addWorksheet("Responses");
  sheet.addRow(["Submitted At", ...results.form.fields.map((f) => safeSpreadsheetText(f.label))]);
  for (const r of results.responses) {
    sheet.addRow([
      r.submittedAt,
      ...results.form.fields.map((f) => {
        const v = r.answers[f.id];
        return typeof v === "number" ? v : safeSpreadsheetText(v);
      }),
    ]);
  }
  const buf = Buffer.from(await wb.xlsx.writeBuffer());
  return { filename: `form-${results.form.shareCode.toLowerCase()}-responses.xlsx`, body: buf };
}
