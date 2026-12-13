import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, parseSettings, questionSchema, quizSchema } from "@/lib/validation/quiz";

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
