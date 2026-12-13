import { z } from "zod";

export const emailSchema = z.string().trim().toLowerCase().email("Enter a valid email");
export const passwordSchema = z
  .string()
  .min(8, "At least 8 characters")
  .max(72, "At most 72 characters")
  .regex(/[A-Za-z]/, "Include a letter")
  .regex(/\d/, "Include a number");

export const displayNameProfileSchema = z.string().trim().min(2, "At least 2 characters").max(40, "At most 40 characters");

export const loginSchema = z.object({ email: emailSchema, password: z.string().min(1, "Password required") });
export const signupSchema = z.object({
  displayName: displayNameProfileSchema,
  email: emailSchema,
  password: passwordSchema,
});
export const profileSchema = z.object({ displayName: displayNameProfileSchema });
export const forgotSchema = z.object({ email: emailSchema });
export const resetSchema = z.object({ password: passwordSchema });

export type LoginInput = z.infer<typeof loginSchema>;
export type SignupInput = z.infer<typeof signupSchema>;
export type ProfileInput = z.infer<typeof profileSchema>;
