"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowDown, ArrowUp, BarChart3, Copy, ExternalLink, Plus, Rocket, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/ui/field";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { CHOICE_FIELD_TYPES, type FieldType, type FormStatus } from "@/lib/validation/form";
import {
  deleteFormAction,
  saveFormFieldsAction,
  setFormStatusAction,
  updateFormMetaAction,
} from "@/app/forms/actions";
import type { FormWithFields } from "@/server/services/form-service";

type EditableField = {
  id?: string;
  key: string;
  fieldType: FieldType;
  label: string;
  description: string;
  required: boolean;
  options: string[];
};

const TYPE_LABELS: Record<FieldType, string> = {
  single_choice: "Radio buttons (single choice)",
  multiple_choice: "Checkboxes (multiple choice)",
  dropdown: "Picklist / Dropdown",
  short_text: "Short text",
  long_text: "Rich text / Long answer",
  rating: "Rating (1–5 stars)",
};

function toLocalDateTimeInput(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function FormBuilder({ form, shareUrl }: { form: FormWithFields; shareUrl: string }) {
  const router = useRouter();
  const [title, setTitle] = useState(form.title);
  const [description, setDescription] = useState(form.description);
  const [status, setStatus] = useState<FormStatus>(form.status);
  const [requireLogin, setRequireLogin] = useState(form.requireLogin);
  const [allowMultipleResponses, setAllowMultipleResponses] = useState(form.allowMultipleResponses);
  const [showResultsAfterSubmit, setShowResultsAfterSubmit] = useState(form.showResultsAfterSubmit);
  const [closesAt, setClosesAt] = useState(form.closesAt ? toLocalDateTimeInput(form.closesAt) : "");
  const [fields, setFields] = useState<EditableField[]>(
    form.fields.map((f) => ({
      id: f.id,
      key: f.id,
      fieldType: f.fieldType,
      label: f.label,
      description: f.description,
      required: f.required,
      options: f.options.length ? f.options : ["Option 1", "Option 2"],
    })),
  );
  const [pending, start] = useTransition();

  function addField() {
    setFields((list) => [
      ...list,
      {
        key: `new-${Date.now()}-${Math.random()}`,
        fieldType: "single_choice",
        label: "",
        description: "",
        required: true,
        options: ["Option 1", "Option 2"],
      },
    ]);
  }

  function updateField(idx: number, patch: Partial<EditableField>) {
    setFields((list) => list.map((f, i) => (i === idx ? { ...f, ...patch } : f)));
  }

  function moveField(idx: number, delta: -1 | 1) {
    setFields((list) => {
      const target = idx + delta;
      if (target < 0 || target >= list.length) return list;
      const copy = [...list];
      [copy[idx], copy[target]] = [copy[target], copy[idx]];
      return copy;
    });
  }

  function duplicateField(idx: number) {
    setFields((list) => {
      const src = list[idx];
      if (!src || list.length >= 50) return list;
      const copy = [...list];
      copy.splice(idx + 1, 0, {
        ...src,
        id: undefined,
        key: `dup-${Date.now()}-${Math.random()}`,
        options: [...src.options],
      });
      return copy;
    });
  }

  async function persistAll(): Promise<boolean> {
    const parsedClose = closesAt ? new Date(closesAt) : null;
    const closesAtIso = parsedClose && !Number.isNaN(parsedClose.getTime()) ? parsedClose.toISOString() : null;
    const metaRes = await updateFormMetaAction(form.id, {
      title,
      description,
      kind: form.kind,
      requireLogin,
      allowMultipleResponses,
      showResultsAfterSubmit,
      closesAt: closesAtIso,
    });
    if (!metaRes.ok) {
      toast.error(metaRes.error);
      return false;
    }

    const sentKeys = fields.map((f) => f.key);
    const payload = fields.map((f) => ({
      ...(f.id ? { id: f.id } : {}),
      fieldType: f.fieldType,
      label: f.label,
      description: f.description,
      required: f.required,
      options: CHOICE_FIELD_TYPES.has(f.fieldType) ? f.options.map((o) => o.trim()).filter(Boolean) : [],
    }));

    let fieldsRes = await saveFormFieldsAction(form.id, payload, false);
    if (!fieldsRes.ok && fieldsRes.code === "HAS_ANSWERS") {
      const confirmed = window.confirm(
        "One or more removed questions already have collected responses. Deleting them will permanently delete those answers. Continue?",
      );
      if (!confirmed) return false;
      fieldsRes = await saveFormFieldsAction(form.id, payload, true);
    }
    if (!fieldsRes.ok) {
      toast.error(fieldsRes.error);
      return false;
    }

    // Merge returned database IDs into editor state by client key without overwriting text typed during save.
    const idByKey = new Map<string, string>();
    sentKeys.forEach((k, i) => {
      const saved = fieldsRes.fields[i];
      if (saved?.id) idByKey.set(k, saved.id);
    });
    setFields((curr) =>
      curr.map((f) => {
        const savedId = idByKey.get(f.key);
        return savedId && !f.id ? { ...f, id: savedId } : f;
      }),
    );
    return true;
  }

  function saveAll() {
    start(async () => {
      const ok = await persistAll();
      if (!ok) return;
      toast.success("Changes saved");
      router.refresh();
    });
  }

  function saveAndPublish() {
    start(async () => {
      const ok = await persistAll();
      if (!ok) return;
      const res = await setFormStatusAction(form.id, "open");
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setStatus("open");
      toast.success("Saved and published! Share the link below.");
      router.refresh();
    });
  }

  function toggleStatus(next: FormStatus) {
    start(async () => {
      const res = await setFormStatusAction(form.id, next);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setStatus(next);
      toast.success(next === "open" ? "Form is now open for voting" : next === "closed" ? "Form closed" : "Moved to draft");
      router.refresh();
    });
  }

  function copyLink() {
    navigator.clipboard
      .writeText(shareUrl)
      .then(() => toast.success("Share link copied"))
      .catch(() => toast.error("Could not copy link"));
  }

  function removeForm() {
    start(async () => {
      const res = await deleteFormAction(form.id);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Form deleted");
      router.replace("/forms");
    });
  }

  return (
    <div className="space-y-6">
      {/* Share & Status Bar */}
      <Card className="flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="font-mono text-sm font-bold text-primary">Code: {form.shareCode}</span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
                status === "open"
                  ? "bg-success/15 text-success"
                  : status === "closed"
                    ? "bg-destructive/15 text-destructive"
                    : "bg-muted text-muted-foreground"
              }`}
            >
              {status}
            </span>
          </div>
          <p className="text-xs text-muted-foreground">{form.responseCount} responses collected</p>
          <p className="break-all font-mono text-xs text-foreground/80">{shareUrl}</p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={copyLink}>
            <Copy className="size-3.5" /> Copy link
          </Button>
          {status === "open" && (
            <Button asChild variant="outline" size="sm">
              <Link href={`/f/${form.shareCode}`} target="_blank">
                <ExternalLink className="size-3.5" /> View live
              </Link>
            </Button>
          )}
          <Button asChild variant="outline" size="sm">
            <Link href={`/forms/${form.id}/results`}>
              <BarChart3 className="size-3.5" /> Results
            </Link>
          </Button>
          {status !== "open" ? (
            <Button size="sm" disabled={pending} onClick={saveAndPublish}>
              <Rocket className="size-3.5" /> Save &amp; Publish
            </Button>
          ) : (
            <Button variant="outline" size="sm" disabled={pending} onClick={() => toggleStatus("closed")}>
              Close voting
            </Button>
          )}
        </div>
      </Card>

      {/* Form Metadata */}
      <Card className="space-y-4 p-6">
        <h2 className="text-lg font-bold">Details &amp; Settings</h2>
        <Field label="Title">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={140} />
        </Field>
        <Field label="Description">
          <Textarea value={description} onChange={(e) => setDescription(e.target.value)} maxLength={1000} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Auto-close date/time (optional)">
            <Input type="datetime-local" value={closesAt} onChange={(e) => setClosesAt(e.target.value)} />
          </Field>
        </div>
        <div className="grid gap-3 pt-1 text-sm sm:grid-cols-3">
          <label className="flex items-center gap-2 rounded-xl border border-border p-3">
            <input type="checkbox" checked={showResultsAfterSubmit} onChange={(e) => setShowResultsAfterSubmit(e.target.checked)} className="size-4 accent-primary" />
            Show results after voting
          </label>
          <label className="flex items-center gap-2 rounded-xl border border-border p-3">
            <input type="checkbox" checked={requireLogin} onChange={(e) => setRequireLogin(e.target.checked)} className="size-4 accent-primary" />
            Require sign-in
          </label>
          <label className="flex items-center gap-2 rounded-xl border border-border p-3">
            <input type="checkbox" checked={allowMultipleResponses} onChange={(e) => setAllowMultipleResponses(e.target.checked)} className="size-4 accent-primary" />
            Allow multiple responses
          </label>
        </div>
      </Card>

      {/* Fields Builder */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">Questions ({fields.length})</h2>
          <Button variant="outline" size="sm" onClick={addField}>
            <Plus className="size-4" /> Add question
          </Button>
        </div>

        {fields.map((f, idx) => {
          const isChoice = CHOICE_FIELD_TYPES.has(f.fieldType);
          return (
            <Card key={f.key} className="space-y-4 p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-mono text-xs font-semibold text-muted-foreground">Q{idx + 1}</span>
                <div className="flex items-center gap-1">
                  <Button type="button" variant="ghost" size="sm" disabled={idx === 0} onClick={() => moveField(idx, -1)} aria-label="Move up">
                    <ArrowUp className="size-4" />
                  </Button>
                  <Button type="button" variant="ghost" size="sm" disabled={idx === fields.length - 1} onClick={() => moveField(idx, 1)} aria-label="Move down">
                    <ArrowDown className="size-4" />
                  </Button>
                  <Button type="button" variant="ghost" size="sm" disabled={fields.length >= 50} onClick={() => duplicateField(idx)} aria-label="Duplicate question">
                    <Copy className="size-4" />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={fields.length <= 1}
                    onClick={() => setFields((list) => list.filter((_, i) => i !== idx))}
                    aria-label="Remove question"
                  >
                    <Trash2 className="size-4 text-destructive" />
                  </Button>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <Field label="Question">
                    <Input
                      value={f.label}
                      onChange={(e) => updateField(idx, { label: e.target.value })}
                      placeholder="Ask a question..."
                      maxLength={240}
                    />
                  </Field>
                </div>
                <Field label="Type">
                  <Select
                    value={f.fieldType}
                    onChange={(e) => updateField(idx, { fieldType: e.target.value as FieldType })}
                  >
                    {Object.entries(TYPE_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </Select>
                </Field>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex-1 min-w-[200px]">
                  <Input
                    value={f.description}
                    onChange={(e) => updateField(idx, { description: e.target.value })}
                    placeholder="Helper text (optional)"
                    maxLength={400}
                    className="h-9 text-xs"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs font-medium">
                  <input
                    type="checkbox"
                    checked={f.required}
                    onChange={(e) => updateField(idx, { required: e.target.checked })}
                    className="size-4 accent-primary"
                  />
                  Required
                </label>
              </div>

              {isChoice && (
                <div className="space-y-2 border-t border-border pt-3">
                  <p className="text-xs font-semibold text-muted-foreground">Options</p>
                  {f.options.map((opt, optIdx) => (
                    <div key={optIdx} className="flex items-center gap-2">
                      <Input
                        value={opt}
                        onChange={(e) => {
                          const next = [...f.options];
                          next[optIdx] = e.target.value;
                          updateField(idx, { options: next });
                        }}
                        placeholder={`Option ${optIdx + 1}`}
                        maxLength={160}
                        className="h-9 text-sm"
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={f.options.length <= 2}
                        onClick={() => updateField(idx, { options: f.options.filter((_, i) => i !== optIdx) })}
                        aria-label="Remove option"
                      >
                        <Trash2 className="size-3.5 text-muted-foreground" />
                      </Button>
                    </div>
                  ))}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={f.options.length >= 20}
                    onClick={() => updateField(idx, { options: [...f.options, `Option ${f.options.length + 1}`] })}
                  >
                    <Plus className="size-3.5" /> Add option
                  </Button>
                </div>
              )}
            </Card>
          );
        })}
      </div>

      {/* Bottom Add Question */}
      <div className="flex justify-center">
        <Button type="button" variant="outline" onClick={addField} disabled={fields.length >= 50}>
          <Plus className="size-4" /> Add another question
        </Button>
      </div>

      {/* Footer Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ConfirmButton
          variant="outline"
          confirmLabel="Delete form"
          title="Delete this form?"
          description="All questions and submitted responses will be permanently removed."
          onConfirm={removeForm}
        >
          <Trash2 className="size-4" /> Delete
        </ConfirmButton>
        <div className="flex flex-wrap gap-2">
          <Button size="lg" variant={status === "open" ? "default" : "outline"} disabled={pending} onClick={saveAll}>
            <Save className="size-4" /> {pending ? "Saving…" : "Save changes"}
          </Button>
          {status !== "open" && (
            <Button size="lg" disabled={pending} onClick={saveAndPublish}>
              <Rocket className="size-4" /> Save &amp; Publish
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
