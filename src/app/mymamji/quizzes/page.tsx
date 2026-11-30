import { AdminShell } from "@/components/admin/admin-shell";
import { RowAction } from "@/components/admin/row-action";
import { requireAdmin } from "@/server/auth/session";
import { listQuizzes } from "@/server/services/admin-service";
import { setQuizStatusAction } from "../actions";

export const dynamic = "force-dynamic";

export default async function AdminQuizzesPage() {
  await requireAdmin();
  const quizzes = await listQuizzes();
  return (
    <AdminShell title="Quizzes">
      <div className="overflow-x-auto rounded-2xl border border-border">
        <table className="w-full text-left text-sm">
          <thead className="bg-muted text-xs uppercase text-muted-foreground">
            <tr>
              <th className="px-3 py-2">Title</th>
              <th className="px-3 py-2">Creator</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">Created</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {quizzes.map((q) => (
              <tr key={q.id} className="border-t border-border">
                <td className="px-3 py-2 font-medium">{q.title}</td>
                <td className="px-3 py-2">{q.creator}</td>
                <td className="px-3 py-2">{q.status}</td>
                <td className="px-3 py-2">{new Date(q.createdAt).toLocaleDateString()}</td>
                <td className="px-3 py-2 text-right">
                  {q.status === "archived" ? (
                    <RowAction label="Restore to draft" run={setQuizStatusAction.bind(null, q.id, "draft")} />
                  ) : (
                    <RowAction
                      label="Archive"
                      confirm={{ title: `Archive "${q.title}"?`, description: "It can no longer be hosted until restored." }}
                      run={setQuizStatusAction.bind(null, q.id, "archived")}
                    />
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AdminShell>
  );
}
