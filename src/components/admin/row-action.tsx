"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";

type Run = () => Promise<{ ok: true; data: null } | { ok: false; error: string }>;

/** One admin button. `confirm` asks first (used for suspend / demote / archive). */
export function RowAction({ label, run, confirm }: { label: string; run: Run; confirm?: { title: string; description: string } }) {
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    const res = await run();
    setBusy(false);
    if (!res.ok) toast.error(res.error);
    else toast.success("Done");
  };
  if (confirm) {
    return (
      <ConfirmButton variant="outline" size="sm" confirmLabel={label} title={confirm.title} description={confirm.description} onConfirm={go}>
        {label}
      </ConfirmButton>
    );
  }
  return (
    <Button variant="outline" size="sm" disabled={busy} onClick={go}>
      {label}
    </Button>
  );
}
