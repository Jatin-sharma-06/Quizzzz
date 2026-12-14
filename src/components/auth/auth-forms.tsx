"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import type { ZodType } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { createSupabaseBrowserClient } from "@/server/db/supabase-browser";
import { publicEnv } from "@/lib/env";
import { safeNext } from "@/lib/safe-redirect";
import {
  forgotSchema,
  loginSchema,
  resetSchema,
  signupSchema,
  type LoginInput,
  type SignupInput,
} from "@/lib/validation/auth";

function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5 text-sm font-medium">
      <span>{label}</span>
      {children}
      {error && (
        <span role="alert" className="block text-xs font-normal text-destructive">
          {error}
        </span>
      )}
    </label>
  );
}

function Submit({ busy, children }: { busy: boolean; children: React.ReactNode }) {
  return (
    <Button type="submit" className="w-full" disabled={busy}>
      {busy && <Loader2 className="size-4 animate-spin" />}
      {children}
    </Button>
  );
}


function useZodForm<T extends Record<string, unknown>>(schema: ZodType<T>) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return useForm<T>({ resolver: zodResolver(schema as any) });
}

const isNetworkAuthError = (err: { status?: number; name?: string; message?: string }) =>
  err.status === 0 || err.name === "AuthRetryableFetchError" || /fetch|network/i.test(err.message ?? "");

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const form = useZodForm<LoginInput>(loginSchema);
  const { register, handleSubmit, formState } = form;

  async function onSubmit(values: LoginInput) {
    try {
      const { error } = await createSupabaseBrowserClient().auth.signInWithPassword(values);
      if (error) {
        return toast.error(
          isNetworkAuthError(error)
            ? "Could not reach the authentication server. Check your internet connection or Supabase project status."
            : "Invalid email or password, or email not verified.",
        );
      }
      router.replace(safeNext(params.get("next")));
      router.refresh();
    } catch {
      toast.error("Could not reach the authentication server. Check your internet connection or Supabase project status.");
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <Field label="Email" error={formState.errors.email?.message}>
        <Input type="email" autoComplete="email" {...register("email")} />
      </Field>
      <Field label="Password" error={formState.errors.password?.message}>
        <Input type="password" autoComplete="current-password" {...register("password")} />
      </Field>
      <Submit busy={formState.isSubmitting}>Sign in</Submit>
      <div className="flex justify-between text-sm text-muted-foreground">
        <Link href="/forgot-password" className="hover:text-foreground">Forgot password?</Link>
        <Link href="/signup" className="hover:text-foreground">Create account</Link>
      </div>
    </form>
  );
}

export function SignupForm() {
  const router = useRouter();
  const form = useZodForm<SignupInput>(signupSchema);
  const { register, handleSubmit, formState } = form;

  async function onSubmit(values: SignupInput) {
    try {
      const apiRes = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const body = (await apiRes.json().catch(() => null)) as { ok?: boolean; fallback?: boolean; error?: string } | null;

      if (!body?.fallback) {
        if (!apiRes.ok || !body?.ok) {
          return toast.error(body?.error ?? "Could not create the account. Try a different email.");
        }
        toast.success("Check your inbox to verify your email.");
        router.replace("/login");
        return;
      }

      const { error } = await createSupabaseBrowserClient().auth.signUp({
        email: values.email,
        password: values.password,
        options: {
          data: { display_name: values.displayName },
          emailRedirectTo: `${publicEnv.NEXT_PUBLIC_APP_URL}/auth/callback`,
        },
      });
      if (error) {
        console.error("Signup failed:", error.status, error.code, error.message);
        if (isNetworkAuthError(error))
          return toast.error("Could not reach the authentication server. Check your internet connection or Supabase project status.");
        if (error.code === "over_email_send_rate_limit" || error.status === 429)
          return toast.error("Too many emails sent recently. Wait a while, or ask the admin to adjust email settings.");
        if (error.code === "weak_password") return toast.error("That password is too weak. Try a longer one.");
        return toast.error("Could not create the account. Try a different email.");
      }
      toast.success("Check your inbox to verify your email.");
      router.replace("/login");
    } catch {
      toast.error("Could not reach the authentication server. Check your internet connection or Supabase project status.");
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <Field label="Display name" error={formState.errors.displayName?.message}>
        <Input autoComplete="name" {...register("displayName")} />
      </Field>
      <Field label="Email" error={formState.errors.email?.message}>
        <Input type="email" autoComplete="email" {...register("email")} />
      </Field>
      <Field label="Password" error={formState.errors.password?.message}>
        <Input type="password" autoComplete="new-password" {...register("password")} />
      </Field>
      <Submit busy={formState.isSubmitting}>Create account</Submit>
      <p className="text-center text-sm text-muted-foreground">
        Already registered? <Link href="/login" className="font-medium text-foreground">Sign in</Link>
      </p>
    </form>
  );
}

export function ForgotForm() {
  const form = useZodForm<{ email: string }>(forgotSchema);
  const { register, handleSubmit, formState } = form;

  async function onSubmit({ email }: { email: string }) {
    try {
      const apiRes = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const body = (await apiRes.json().catch(() => null)) as { ok?: boolean; fallback?: boolean; error?: string } | null;

      if (!body?.fallback) {
        if (apiRes.status === 429 || apiRes.status === 400 || apiRes.status === 403) {
          return toast.error(body?.error ?? "Could not process request.");
        }
        toast.success("If that email is registered, a reset link is on its way.");
        return;
      }

      const { error } = await createSupabaseBrowserClient().auth.resetPasswordForEmail(email, {
        redirectTo: `${publicEnv.NEXT_PUBLIC_APP_URL}/auth/callback?next=/reset-password`,
      });
      if (error && isNetworkAuthError(error)) {
        return toast.error("Could not reach the authentication server. Check your internet connection or Supabase project status.");
      }
      // Same message either way: do not reveal whether the email exists.
      toast.success("If that email is registered, a reset link is on its way.");
    } catch {
      toast.error("Could not reach the authentication server. Check your internet connection or Supabase project status.");
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <Field label="Email" error={formState.errors.email?.message}>
        <Input type="email" autoComplete="email" {...register("email")} />
      </Field>
      <Submit busy={formState.isSubmitting}>Send reset link</Submit>
      <p className="text-center text-sm text-muted-foreground">
        <Link href="/login" className="font-medium text-foreground">Back to sign in</Link>
      </p>
    </form>
  );
}

export function ResetForm() {
  const router = useRouter();
  const form = useZodForm<{ password: string }>(resetSchema);
  const { register, handleSubmit, formState } = form;

  async function onSubmit({ password }: { password: string }) {
    try {
      const { error } = await createSupabaseBrowserClient().auth.updateUser({ password });
      if (error) {
        return toast.error(
          isNetworkAuthError(error)
            ? "Could not reach the authentication server. Check your internet connection or Supabase project status."
            : "Reset link expired. Request a new one.",
        );
      }
      toast.success("Password updated.");
      router.replace("/dashboard");
    } catch {
      toast.error("Could not reach the authentication server. Check your internet connection or Supabase project status.");
    }
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <Field label="New password" error={formState.errors.password?.message}>
        <Input type="password" autoComplete="new-password" {...register("password")} />
      </Field>
      <Submit busy={formState.isSubmitting}>Update password</Submit>
      <p className="text-center text-sm text-muted-foreground">
        Link expired? <Link href="/forgot-password" className="font-medium text-foreground">Request a new one</Link>
      </p>
    </form>
  );
}
