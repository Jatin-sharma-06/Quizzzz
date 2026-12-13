"use client";

import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { profileSchema, type ProfileInput } from "@/lib/validation/auth";
import { updateProfileAction } from "@/app/profile/actions";

export function ProfileForm({ defaultDisplayName }: { defaultDisplayName: string }) {
  const router = useRouter();
  const { register, handleSubmit, formState } = useForm<ProfileInput>({
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    resolver: zodResolver(profileSchema as any),
    defaultValues: { displayName: defaultDisplayName },
  });

  async function onSubmit(values: ProfileInput) {
    const res = await updateProfileAction(values);
    if (!res.ok) return toast.error(res.error);
    toast.success("Profile updated");
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <Field label="Display name" error={formState.errors.displayName?.message} hint="Shown in your dashboard and header.">
        <Input {...register("displayName")} maxLength={40} autoComplete="name" />
      </Field>
      <Button type="submit" disabled={formState.isSubmitting}>
        {formState.isSubmitting && <Loader2 className="size-4 animate-spin" />}
        Save changes
      </Button>
    </form>
  );
}
