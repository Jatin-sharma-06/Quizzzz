import { AuthShell } from "@/components/auth/auth-shell";
import { SignupForm } from "@/components/auth/auth-forms";

export default function SignupPage() {
  return (
    <AuthShell title="Create your account" subtitle="Host live quizzes in minutes. Email verification required.">
      <SignupForm />
    </AuthShell>
  );
}
