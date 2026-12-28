import { z } from "zod";

export const settingsSchema = z.object({
  leaderboard: z.enum(["during", "after_question", "end_only"]),
  maxParticipants: z.number().int().min(1, "At least 1").max(1000, "At most 1000"),
  showResults: z.boolean(),
});
export type QuizSettings = z.infer<typeof settingsSchema>;

export const DEFAULT_SETTINGS: QuizSettings = { leaderboard: "after_question", maxParticipants: 100, showResults: true };

/** Merge stored jsonb over defaults; fall back to defaults if the stored value is malformed. */
export function parseSettings(raw: unknown): QuizSettings {
  const base = typeof raw === "object" && raw !== null ? raw : {};
  const parsed = settingsSchema.safeParse({ ...DEFAULT_SETTINGS, ...base });
  return parsed.success ? parsed.data : DEFAULT_SETTINGS;
}

export const quizSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(120),
  description: z.string().trim().max(2000),
  category: z.string().trim().min(1, "Category is required").max(60),
  difficulty: z.enum(["easy", "medium", "hard"]),
  instructions: z.string().trim().max(4000),
  visibility: z.enum(["private", "unlisted", "public"]),
  settings: settingsSchema,
});
export type QuizInput = z.infer<typeof quizSchema>;

const questionFields = {
  questionText: z.string().trim().min(1, "Question text is required").max(1000),
  points: z.number().int("Whole number").min(0).max(10000),
  timeLimitSeconds: z.number().int("Whole number").min(5, "Min 5 seconds").max(600, "Max 600 seconds"),
  explanation: z.string().trim().max(1000),
  correctIndex: z.number().int().min(0, "Select the correct answer"),
};
const optionText = z.string().trim().min(1, "Option cannot be empty").max(300);

function checkOptions(texts: string[], correctIndex: number, ctx: z.RefinementCtx) {
  if (correctIndex >= texts.length) ctx.addIssue({ code: "custom", path: ["correctIndex"], message: "Select the correct answer" });
  if (new Set(texts.map((t) => t.trim().toLowerCase())).size !== texts.length)
    ctx.addIssue({ code: "custom", path: ["options"], message: "Options must all be different" });
}

/** Server-side shape: options are plain strings. */
export const questionSchema = z
  .object({ ...questionFields, options: z.array(optionText).min(2, "At least 2 options").max(6, "At most 6 options") })
  .superRefine((v, ctx) => checkOptions(v.options, v.correctIndex, ctx));
export type QuestionInput = z.infer<typeof questionSchema>;

/** Client form shape: react-hook-form field arrays need objects. */
export const questionFormSchema = z
  .object({ ...questionFields, options: z.array(z.object({ text: optionText })).min(2, "At least 2 options").max(6, "At most 6 options") })
  .superRefine((v, ctx) =>
    checkOptions(
      v.options.map((o) => o.text),
      v.correctIndex,
      ctx,
    ),
  );
export type QuestionFormValues = z.infer<typeof questionFormSchema>;

export const uuidSchema = z.string().uuid();
export const reorderSchema = z.array(z.string().uuid()).min(1).max(500);

/** Adjusts the selected correct-answer index when an option row is removed. Returns -1 when the correct option itself was removed. */
export function adjustCorrectIndexOnRemove(current: number, removedIndex: number): number {
  if (current < 0 || removedIndex === current) return -1;
  return removedIndex < current ? current - 1 : current;
}
