"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/server/auth/session";
import { createSupabaseServerClient } from "@/server/db/supabase-server";
import { profileSchema } from "@/lib/validation/auth";

type Res = { ok: true; data: { displayName: string } } | { ok: false; error: string };
const bad = (error: string): { ok: false; error: string } => ({ ok: false, error });

export async function updateProfileAction(input: unknown): Promise<Res> {
  const user = await getCurrentUser();
  if (!user) return bad("Please sign in.");

  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) return bad(parsed.error.issues[0]?.message ?? "Invalid display name.");

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("profiles").update({ display_name: parsed.data.displayName }).eq("id", user.id);
  if (error) return bad("Could not update your profile. Please try again.");

  revalidatePath("/profile");
  revalidatePath("/dashboard");
  revalidatePath("/quizzes");
  revalidatePath("/sessions");
  return { ok: true, data: { displayName: parsed.data.displayName } };
}
