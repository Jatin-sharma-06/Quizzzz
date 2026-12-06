import { z } from "zod";

/** Unambiguous alphabet (no 0/O, 1/I/L). The DB check allows any [A-Z0-9], so codes stay forward compatible. */
export const JOIN_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const JOIN_CODE_LENGTH = 6;

/** Case/space-insensitive name key used for the per-session uniqueness rule. */
export function normalizeName(name: string): string {
  return name.normalize("NFKC").replace(/\s+/g, " ").trim().toLowerCase();
}

export function cleanDisplayName(name: string): string {
  return name.normalize("NFKC").replace(/\s+/g, " ").trim();
}

export const joinCodeSchema = z
  .string()
  .transform((v) => v.trim().toUpperCase())
  .pipe(z.string().regex(/^[A-Z0-9]{6}$/, "Enter the 6-character code"));

export const displayNameSchema = z
  .string()
  .transform(cleanDisplayName)
  .pipe(
    z
      .string()
      .min(1, "Enter a name")
      .max(30, "Name is too long (max 30)")
      // eslint-disable-next-line no-control-regex
      .refine((v) => !/[\u0000-\u001f\u007f<>]/.test(v), "Name contains invalid characters")
      // Format chars (zero-width, bidi overrides) allow invisible or spoofed names; a name needs a visible character.
      .refine((v) => !/[\p{Cf}\p{Cn}\p{Co}\p{Cs}]/u.test(v) && /[\p{L}\p{N}\p{S}\p{P}]/u.test(v), "Name contains invalid characters"),
  );

export const joinInputSchema = z.object({ code: joinCodeSchema, name: displayNameSchema });
export type JoinInput = z.infer<typeof joinInputSchema>;
