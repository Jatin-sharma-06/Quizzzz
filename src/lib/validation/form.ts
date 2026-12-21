import { z } from "zod";

export const formKindSchema = z.enum(["poll", "form"]);
export const formStatusSchema = z.enum(["draft", "open", "closed"]);
export const fieldTypeSchema = z.enum([
  "single_choice",
  "multiple_choice",
  "dropdown",
  "short_text",
  "long_text",
  "rating",
]);

export type FormKind = z.infer<typeof formKindSchema>;
export type FormStatus = z.infer<typeof formStatusSchema>;
export type FieldType = z.infer<typeof fieldTypeSchema>;

export const CHOICE_FIELD_TYPES = new Set<FieldType>(["single_choice", "multiple_choice", "dropdown"]);

export const shareCodeSchema = z
  .string()
  .trim()
  .transform((s) => s.toUpperCase())
  .pipe(z.string().regex(/^[A-Z0-9]{6,8}$/, "Enter a valid 6–8 character code."));

export const formMetaSchema = z.object({
  title: z.string().trim().min(1, "Title is required.").max(140, "Title must be 140 characters or fewer."),
  description: z.string().trim().max(1000, "Description must be 1000 characters or fewer.").default(""),
  kind: formKindSchema.default("poll"),
  requireLogin: z.boolean().default(false),
  allowMultipleResponses: z.boolean().default(false),
  showResultsAfterSubmit: z.boolean().default(true),
  closesAt: z
    .string()
    .trim()
    .optional()
    .nullable()
    .transform((v) => (v ? v : null)),
});

export type FormMetaInput = z.infer<typeof formMetaSchema>;

export const createFormSchema = formMetaSchema.extend({
  options: z.array(z.string().trim().min(1).max(160)).max(20).optional(),
});

export type CreateFormInput = z.infer<typeof createFormSchema>;

export const formFieldInputSchema = z
  .object({
    id: z.string().uuid().optional(),
    fieldType: fieldTypeSchema,
    label: z.string().trim().min(1, "Question label is required.").max(240, "Label must be 240 characters or fewer."),
    description: z.string().trim().max(400).default(""),
    required: z.boolean().default(true),
    options: z.array(z.string().trim().min(1).max(160)).max(20).default([]),
  })
  .superRefine((field, ctx) => {
    if (CHOICE_FIELD_TYPES.has(field.fieldType)) {
      const unique = new Set(field.options.map((o) => o.toLowerCase()));
      if (field.options.length < 2) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Add at least 2 options.", path: ["options"] });
      } else if (unique.size !== field.options.length) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Options must be unique.", path: ["options"] });
      }
    }
  });

export type FormFieldInput = z.infer<typeof formFieldInputSchema>;

export type StoredFormField = {
  id: string;
  fieldOrder: number;
  fieldType: FieldType;
  label: string;
  description: string;
  required: boolean;
  options: string[];
};

export const submitPayloadSchema = z.object({
  answers: z.record(z.string().uuid(), z.unknown()),
});

export type CleanAnswer = { fieldId: string; value: string | string[] | number };

/** Validates a respondent's raw answer map against the form's actual field definitions. */
export function validateSubmission(
  fields: StoredFormField[],
  rawAnswers: Record<string, unknown>,
): { ok: true; answers: CleanAnswer[] } | { ok: false; error: string; fieldId?: string } {
  const answers: CleanAnswer[] = [];

  for (const field of fields) {
    const raw = rawAnswers[field.id];

    if (field.fieldType === "single_choice" || field.fieldType === "dropdown") {
      const str = typeof raw === "string" ? raw.trim() : "";
      if (!str) {
        if (field.required) return { ok: false, error: `"${field.label}" is required.`, fieldId: field.id };
        continue;
      }
      if (!field.options.includes(str)) {
        return { ok: false, error: `Invalid option selected for "${field.label}".`, fieldId: field.id };
      }
      answers.push({ fieldId: field.id, value: str });
      continue;
    }

    if (field.fieldType === "multiple_choice") {
      const arr = Array.isArray(raw) ? Array.from(new Set(raw.filter((x): x is string => typeof x === "string").map((x) => x.trim()).filter(Boolean))) : [];
      if (arr.length === 0) {
        if (field.required) return { ok: false, error: `Select at least one option for "${field.label}".`, fieldId: field.id };
        continue;
      }
      if (arr.some((x) => !field.options.includes(x))) {
        return { ok: false, error: `Invalid option selected for "${field.label}".`, fieldId: field.id };
      }
      answers.push({ fieldId: field.id, value: arr });
      continue;
    }

    if (field.fieldType === "rating") {
      if (raw === undefined || raw === null || raw === "") {
        if (field.required) return { ok: false, error: `Please rate "${field.label}".`, fieldId: field.id };
        continue;
      }
      const num = typeof raw === "number" ? raw : Number(raw);
      if (!Number.isInteger(num) || num < 1 || num > 5) {
        return { ok: false, error: `Rating for "${field.label}" must be between 1 and 5.`, fieldId: field.id };
      }
      answers.push({ fieldId: field.id, value: num });
      continue;
    }

    const maxLen = field.fieldType === "short_text" ? 300 : 2000;
    const text = typeof raw === "string" ? raw.trim() : "";
    if (!text) {
      if (field.required) return { ok: false, error: `"${field.label}" is required.`, fieldId: field.id };
      continue;
    }
    if (text.length > maxLen) {
      return { ok: false, error: `"${field.label}" must be ${maxLen} characters or fewer.`, fieldId: field.id };
    }
    answers.push({ fieldId: field.id, value: text });
  }

  return { ok: true, answers };
}
