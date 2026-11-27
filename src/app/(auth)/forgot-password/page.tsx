import { AuthShell } from "@/components/auth/auth-shell";
import { ForgotForm } from "@/components/auth/auth-forms";

export default function ForgotPasswordPage() {
  return (
    <AuthShell title="Forgot password" subtitle="We will email you a link to reset it.">
      <ForgotForm />
    </AuthShell>
  );
}
