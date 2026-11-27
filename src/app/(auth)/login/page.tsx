import { Suspense } from "react";
import { AuthShell } from "@/components/auth/auth-shell";
import { LoginForm } from "@/components/auth/auth-forms";

export default function LoginPage() {
  return (
    <AuthShell title="Welcome back" subtitle="Sign in to host and manage your quizzes.">
      <Suspense>
        <LoginForm />
      </Suspense>
    </AuthShell>
  );
}
