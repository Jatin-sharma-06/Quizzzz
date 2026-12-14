import { describe, expect, it } from "vitest";
import { safeNext } from "@/lib/safe-redirect";
import { profileSchema } from "@/lib/validation/auth";
import { displayNameSchema } from "@/lib/validation/session";

describe("safeNext (open-redirect guard)", () => {
  it("allows same-site relative paths", () => {
    expect(safeNext("/quizzes/123?x=1")).toBe("/quizzes/123?x=1");
  });
  it.each(["//evil.com", "/\\evil.com", "https://evil.com", "evil.com", "/ok\n/evil", "/\\/evil.com", ""])("rejects %j", (v) => {
    expect(safeNext(v)).toBe("/dashboard");
  });
  it("falls back for null", () => expect(safeNext(null)).toBe("/dashboard"));
});

describe("display name spoofing", () => {
  it.each(["​", "A​dmin", "‮evil", "⁠x", "́́"])("rejects invisible/format-only %j", (v) => {
    expect(displayNameSchema.safeParse(v).success).toBe(false);
  });
  it("still accepts normal international names and emoji", () => {
    for (const n of ["Ada", "José", "李雷", "Zoë 🎉"]) expect(displayNameSchema.safeParse(n).success).toBe(true);
  });
});

describe("profile display name validation", () => {
  it("trims valid names and rejects too short or too long", () => {
    expect(profileSchema.parse({ displayName: "  Ada Lovelace  " })).toEqual({ displayName: "Ada Lovelace" });
    expect(profileSchema.safeParse({ displayName: "A" }).success).toBe(false);
    expect(profileSchema.safeParse({ displayName: "x".repeat(41) }).success).toBe(false);
  });
});
