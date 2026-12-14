import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/server/db/supabase-server";

export type AppUser = { id: string; email: string | null };
export type AppProfile = {
  id: string;
  email: string;
  displayName: string;
  role: "user" | "admin";
  status: "active" | "suspended";
  createdAt: string;
};

/** Returns the verified user or null (deduplicated per request). Uses getUser() (server-validated), never getSession(). */
export const getCurrentUser = cache(async (): Promise<AppUser | null> => {
  try {
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase.auth.getUser();
    return data.user ? { id: data.user.id, email: data.user.email ?? null } : null;
  } catch {
    return null; // backend not configured / unreachable
  }
});

/** Returns the verified user's profile row (via RLS, deduplicated per request), or null when signed out / unavailable. */
export const getCurrentProfile = cache(async (): Promise<AppProfile | null> => {
  const user = await getCurrentUser();
  if (!user) return null;
  try {
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase
      .from("profiles")
      .select("id,email,display_name,role,status,created_at")
      .eq("id", user.id)
      .maybeSingle();
    if (!data) {
      return {
        id: user.id,
        email: user.email ?? "",
        displayName: "",
        role: "user",
        status: "active",
        createdAt: "",
      };
    }
    return {
      id: data.id,
      email: data.email || user.email || "",
      displayName: data.display_name ?? "",
      role: data.role === "admin" ? "admin" : "user",
      status: data.status === "suspended" ? "suspended" : "active",
      createdAt: data.created_at ?? "",
    };
  } catch {
    return null;
  }
});

export async function requireUser(): Promise<AppUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

/** Verified Super Admin or null. Reuses the per-request profile lookup. */
export async function getAdmin(): Promise<AppUser | null> {
  const profile = await getCurrentProfile();
  return profile?.role === "admin" && profile.status === "active" ? { id: profile.id, email: profile.email || null } : null;
}

export async function requireAdmin(): Promise<AppUser> {
  const user = await requireUser();
  if (!(await getAdmin())) redirect("/dashboard");
  return user;
}

/** Checks whether the signed-in user's account is suspended (reuses the per-request profile lookup). */
export async function isSuspended(userId: string): Promise<boolean> {
  const profile = await getCurrentProfile();
  if (profile?.id === userId) return profile.status === "suspended";
  try {
    const supabase = await createSupabaseServerClient();
    const { data } = await supabase.from("profiles").select("status").eq("id", userId).maybeSingle();
    return data?.status === "suspended";
  } catch {
    return false;
  }
}
