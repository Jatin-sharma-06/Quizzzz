import { redirect } from "next/navigation";
import { getCurrentUser } from "@/server/auth/session";
import { Suspense } from "react";
import { AuthShell } from "@/components/auth/auth-shell";
import { LoginForm } from "@/components/auth/auth-forms";

export default async function LoginPage() {
  if (await getCurrentUser()) redirect("/dashboard");
  return (
    <AuthShell title="Welcome back" subtitle="Sign in to host and manage your quizzes.">
      <Suspense>
        <LoginForm />
      </Suspense>
    </AuthShell>
  );
}
