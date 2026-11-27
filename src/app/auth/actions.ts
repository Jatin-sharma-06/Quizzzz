"use server";

import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/server/db/supabase-server";

export async function signOut() {
  try {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
  } catch {
    /* backend unreachable: still send the user to the login page */
  }
  redirect("/login");
}
