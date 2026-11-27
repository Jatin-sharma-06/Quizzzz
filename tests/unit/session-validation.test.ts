import { describe, expect, it } from "vitest";
import {
  JOIN_CODE_ALPHABET,
  displayNameSchema,
  joinCodeSchema,
  normalizeName,
} from "@/lib/validation/session";

describe("join code", () => {
  it("accepts and uppercases a valid code", () => {
    expect(joinCodeSchema.parse(" ab3k9z ")).toBe("AB3K9Z");
  });
  it("rejects wrong length or characters", () => {
    expect(joinCodeSchema.safeParse("ABC12").success).toBe(false);
    expect(joinCodeSchema.safeParse("ABC12!").success).toBe(false);
    expect(joinCodeSchema.safeParse("ABC1234").success).toBe(false);
  });
  it("generated alphabet has no ambiguous characters and satisfies the DB check", () => {
    expect(JOIN_CODE_ALPHABET).not.toMatch(/[01OIL]/);
    expect(JOIN_CODE_ALPHABET).toMatch(/^[A-Z0-9]+$/);
  });
});

describe("display name", () => {
  it("trims and collapses whitespace", () => {
    expect(displayNameSchema.parse("  Ada   Lovelace ")).toBe("Ada Lovelace");
  });
  it("rejects empty, too long, and markup/control characters", () => {
    expect(displayNameSchema.safeParse("   ").success).toBe(false);
    expect(displayNameSchema.safeParse("x".repeat(31)).success).toBe(false);
    expect(displayNameSchema.safeParse("<b>hi</b>").success).toBe(false);
    expect(displayNameSchema.safeParse("a\u0000b").success).toBe(false);
  });
  it("normalizes names case- and space-insensitively for the uniqueness rule", () => {
    expect(normalizeName("  ADA  lovelace")).toBe(normalizeName("ada Lovelace"));
    expect(normalizeName("ＡＤＡ")).toBe("ada"); // full-width letters fold via NFKC
  });
});
