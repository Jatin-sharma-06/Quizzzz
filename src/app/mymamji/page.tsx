import { AdminShell } from "@/components/admin/admin-shell";
import { Card } from "@/components/ui/card";
import { requireAdmin } from "@/server/auth/session";
import { platformStats } from "@/server/services/admin-service";

export const metadata = { title: "Admin - Quizzzz" };
export const dynamic = "force-dynamic";

export default async function AdminPage() {
  await requireAdmin();
  const s = await platformStats();
  const items = [
    ["Users", s.users],
    ["Quizzes", s.quizzes],
    ["Sessions", s.sessions],
    ["Live now", s.liveSessions],
    ["Players (all time)", s.players],
    ["Answers recorded", s.answers],
  ] as const;
  return (
    <AdminShell title="Super Admin">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map(([label, n]) => (
          <Card key={label} className="p-6">
            <p className="text-sm text-muted-foreground">{label}</p>
            <p className="mt-1 text-3xl font-bold">{n.toLocaleString()}</p>
          </Card>
        ))}
      </div>
    </AdminShell>
  );
}
