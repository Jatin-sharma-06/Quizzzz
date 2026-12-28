import { describe, expect, it } from "vitest";
import { adjustCorrectIndexOnRemove, DEFAULT_SETTINGS, parseSettings, questionSchema, quizSchema } from "@/lib/validation/quiz";

const validQuestion = {
  questionText: "Capital of France?",
  points: 100,
  timeLimitSeconds: 20,
  explanation: "",
  options: ["Paris", "Rome", "Madrid"],
  correctIndex: 0,
};

describe("questionSchema", () => {
  it("accepts a valid question", () => {
    expect(questionSchema.safeParse(validQuestion).success).toBe(true);
  });
  it("rejects fewer than 2 options", () => {
    expect(questionSchema.safeParse({ ...validQuestion, options: ["Only"] }).success).toBe(false);
  });
  it("rejects more than 6 options", () => {
    const options = ["a", "b", "c", "d", "e", "f", "g"];
    expect(questionSchema.safeParse({ ...validQuestion, options }).success).toBe(false);
  });
  it("rejects a correct index outside the options", () => {
    expect(questionSchema.safeParse({ ...validQuestion, correctIndex: 3 }).success).toBe(false);
  });
  it("rejects duplicate options (case-insensitive)", () => {
    expect(questionSchema.safeParse({ ...validQuestion, options: ["Paris", "paris"] }).success).toBe(false);
  });
  it("rejects out-of-range time limits and non-integer points", () => {
    expect(questionSchema.safeParse({ ...validQuestion, timeLimitSeconds: 2 }).success).toBe(false);
    expect(questionSchema.safeParse({ ...validQuestion, points: 1.5 }).success).toBe(false);
  });
});

describe("quizSchema and settings", () => {
  const quiz = {
    title: "Geo",
    description: "",
    category: "general",
    difficulty: "medium",
    instructions: "",
    visibility: "private",
    settings: DEFAULT_SETTINGS,
  };
  it("accepts a valid quiz and rejects an empty title", () => {
    expect(quizSchema.safeParse(quiz).success).toBe(true);
    expect(quizSchema.safeParse({ ...quiz, title: "  " }).success).toBe(false);
  });
  it("caps max participants", () => {
    expect(quizSchema.safeParse({ ...quiz, settings: { ...DEFAULT_SETTINGS, maxParticipants: 5000 } }).success).toBe(false);
  });
  it("parseSettings falls back to defaults for malformed data", () => {
    expect(parseSettings({ maxParticipants: "lots" })).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings({ maxParticipants: 50 }).maxParticipants).toBe(50);
    expect(parseSettings({ leaderboard: "end_only", showResults: false })).toEqual({
      leaderboard: "end_only",
      maxParticipants: DEFAULT_SETTINGS.maxParticipants,
      showResults: false,
    });
  });
});

describe("adjustCorrectIndexOnRemove", () => {
  it("keeps the same correct option when removing above or below it", () => {
    // A, B, C, D with C (2) correct: removing A (0) shifts C to 1; removing D (3) keeps C at 2.
    expect(adjustCorrectIndexOnRemove(2, 0)).toBe(1);
    expect(adjustCorrectIndexOnRemove(2, 3)).toBe(2);
    // D (3) correct: removing A (0) shifts D to 2.
    expect(adjustCorrectIndexOnRemove(3, 0)).toBe(2);
  });

  it("clears selection to -1 when removing the correct option itself and blocks save", () => {
    expect(adjustCorrectIndexOnRemove(2, 2)).toBe(-1);
    expect(adjustCorrectIndexOnRemove(-1, 0)).toBe(-1);
    const res = questionSchema.safeParse({ ...validQuestion, correctIndex: -1 });
    expect(res.success).toBe(false);
    if (!res.success) {
      expect(res.error.issues.some((issue) => issue.message === "Select the correct answer")).toBe(true);
    }
  });
});
