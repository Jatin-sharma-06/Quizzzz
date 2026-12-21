import { describe, expect, it } from "vitest";
import {
  formFieldInputSchema,
  formMetaSchema,
  shareCodeSchema,
  validateSubmission,
  type StoredFormField,
} from "@/lib/validation/form";

const sampleFields: StoredFormField[] = [
  { id: "11111111-1111-1111-1111-111111111111", fieldOrder: 0, fieldType: "single_choice", label: "Favorite color", description: "", required: true, options: ["Blue", "Green"] },
  { id: "22222222-2222-2222-2222-222222222222", fieldOrder: 1, fieldType: "multiple_choice", label: "Days", description: "", required: false, options: ["Mon", "Tue", "Wed"] },
  { id: "33333333-3333-3333-3333-333333333333", fieldOrder: 2, fieldType: "rating", label: "Score", description: "", required: true, options: [] },
  { id: "44444444-4444-4444-4444-444444444444", fieldOrder: 3, fieldType: "short_text", label: "Name", description: "", required: false, options: [] },
];

describe("form validation", () => {
  it("normalizes and validates share codes", () => {
    expect(shareCodeSchema.parse("ab34cd")).toBe("AB34CD");
    expect(shareCodeSchema.safeParse("abc").success).toBe(false);
    expect(shareCodeSchema.safeParse("ABC!@#").success).toBe(false);
  });

  it("validates form metadata defaults", () => {
    const parsed = formMetaSchema.parse({ title: "Team Poll" });
    expect(parsed.kind).toBe("poll");
    expect(parsed.requireLogin).toBe(false);
    expect(parsed.showResultsAfterSubmit).toBe(true);
    expect(formMetaSchema.safeParse({ title: "   " }).success).toBe(false);
  });

  it("enforces at least 2 unique options on choice fields", () => {
    expect(formFieldInputSchema.safeParse({ fieldType: "single_choice", label: "Q", options: ["Only one"] }).success).toBe(false);
    expect(formFieldInputSchema.safeParse({ fieldType: "single_choice", label: "Q", options: ["Yes", "yes"] }).success).toBe(false);
    expect(formFieldInputSchema.safeParse({ fieldType: "single_choice", label: "Q", options: ["Yes", "No"] }).success).toBe(true);
  });

  it("accepts a valid submission and omits empty optional fields", () => {
    const res = validateSubmission(sampleFields, {
      [sampleFields[0].id]: "Blue",
      [sampleFields[1].id]: ["Mon", "Mon", "Wed"],
      [sampleFields[2].id]: 5,
      [sampleFields[3].id]: "   ",
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.answers).toHaveLength(3);
      expect(res.answers[1].value).toEqual(["Mon", "Wed"]);
    }
  });

  it("rejects missing required fields, forged options, and out-of-range ratings", () => {
    expect(validateSubmission(sampleFields, { [sampleFields[2].id]: 4 }).ok).toBe(false);
    expect(validateSubmission(sampleFields, { [sampleFields[0].id]: "Forged", [sampleFields[2].id]: 4 }).ok).toBe(false);
    expect(validateSubmission(sampleFields, { [sampleFields[0].id]: "Blue", [sampleFields[2].id]: 6 }).ok).toBe(false);
    expect(validateSubmission(sampleFields, { [sampleFields[0].id]: "Blue", [sampleFields[1].id]: ["Sun"], [sampleFields[2].id]: 4 }).ok).toBe(false);
  });
});
