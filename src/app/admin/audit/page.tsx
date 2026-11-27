import { AdminShell } from "@/components/admin/admin-shell";
import { requireAdmin } from "@/server/auth/session";
import { listAudit } from "@/server/services/admin-service";

export const dynamic = "force-dynamic";

export default async function AdminAuditPage() {
  await requireAdmin();
  const rows = await listAudit();
  return (
    <AdminShell title="Audit log">
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">No admin actions recorded yet.</p>
      ) : (
        <ul className="space-y-1.5 text-sm">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-wrap justify-between gap-2 rounded-xl border border-border px-3 py-2">
              <span>
                <span className="font-mono font-medium">{r.action}</span> by {r.actor} <span className="text-muted-foreground">{r.target}</span>
              </span>
              <span className="text-xs text-muted-foreground">{new Date(r.at).toLocaleString()}</span>
            </li>
          ))}
        </ul>
      )}
    </AdminShell>
  );
}
