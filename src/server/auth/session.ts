import "server-only";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/server/db/supabase-server";

export type AppUser = { id: string; email: string | null };

/** Returns the verified user or null. Uses getUser() (server-validated), never getSession(). */
export async function getCurrentUser(): Promise<AppUser | null> {
  try {
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase.auth.getUser();
    return data.user ? { id: data.user.id, email: data.user.email ?? null } : null;
  } catch {
    return null; // backend not configured / unreachable
  }
}

export async function requireUser(): Promise<AppUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/** Verified Super Admin or a redirect. Role is read through RLS (own row) and re-checked on every call. */
export async function getAdmin(): Promise<AppUser | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.from("profiles").select("role,status").eq("id", user.id).maybeSingle();
  return data?.role === "admin" && data.status === "active" ? user : null;
}

export async function requireAdmin(): Promise<AppUser> {
  const user = await requireUser();
  if (!(await getAdmin())) redirect("/dashboard");
  return user;
}
