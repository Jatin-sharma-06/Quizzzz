"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import * as admin from "@/server/services/admin-service";

type Res = { ok: true; data: null } | { ok: false; error: string };
const id = z.string().uuid();

export async function setUserStatusAction(userId: unknown, status: unknown): Promise<Res> {
  const u = id.safeParse(userId);
  const s = z.enum(["active", "suspended"]).safeParse(status);
  if (!u.success || !s.success) return { ok: false, error: "Invalid request." };
  const res = await admin.setUserStatus(u.data, s.data);
  if (res.ok) revalidatePath("/mymamji/users");
  return res;
}

export async function setUserRoleAction(userId: unknown, role: unknown): Promise<Res> {
  const u = id.safeParse(userId);
  const r = z.enum(["user", "admin"]).safeParse(role);
  if (!u.success || !r.success) return { ok: false, error: "Invalid request." };
  const res = await admin.setUserRole(u.data, r.data);
  if (res.ok) revalidatePath("/mymamji/users");
  return res;
}

export async function setQuizStatusAction(quizId: unknown, status: unknown): Promise<Res> {
  const q = id.safeParse(quizId);
  const s = z.enum(["archived", "draft"]).safeParse(status);
  if (!q.success || !s.success) return { ok: false, error: "Invalid request." };
  const res = await admin.setQuizStatus(q.data, s.data);
  if (res.ok) revalidatePath("/mymamji/quizzes");
  return res;
}
