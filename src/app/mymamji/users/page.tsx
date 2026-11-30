import { AdminShell } from "@/components/admin/admin-shell";
import { RowAction } from "@/components/admin/row-action";
import { requireAdmin } from "@/server/auth/session";
import { listUsers } from "@/server/services/admin-service";
import { setUserRoleAction, setUserStatusAction } from "../actions";

export const dynamic = "force-dynamic";

export default async function AdminUsersPage() {
  const me = await requireAdmin();
  const users = await listUsers();
  return (
    <AdminShell title="Users">
      <div className="overflow-x-auto rounded-2xl border border-border">
        <table className="w-full text-left text-sm">
          <thead className="bg-muted text-xs uppercase text-muted-foreground">
            <tr>
              <th className="px-3 py-2">Email</th>
              <th className="px-3 py-2">Role</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">Quizzes</th>
              <th className="px-3 py-2">Joined</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="border-t border-border">
                <td className="px-3 py-2 font-medium">
                  {u.email}
                  {u.id === me.id && " (you)"}
                </td>
                <td className="px-3 py-2">{u.role}</td>
                <td className="px-3 py-2">{u.status}</td>
                <td className="px-3 py-2">{u.quizCount}</td>
                <td className="px-3 py-2">{new Date(u.createdAt).toLocaleDateString()}</td>
                <td className="px-3 py-2">
                  {u.id !== me.id && (
                    <div className="flex flex-wrap justify-end gap-2">
                      {u.status === "active" ? (
                        <RowAction
                          label="Suspend"
                          confirm={{ title: `Suspend ${u.email}?`, description: "They will no longer be able to create or edit quizzes." }}
                          run={setUserStatusAction.bind(null, u.id, "suspended")}
                        />
                      ) : (
                        <RowAction label="Reactivate" run={setUserStatusAction.bind(null, u.id, "active")} />
                      )}
                      {u.role === "user" ? (
                        <RowAction
                          label="Make admin"
                          confirm={{ title: `Make ${u.email} a Super Admin?`, description: "They will be able to manage all users and quizzes." }}
                          run={setUserRoleAction.bind(null, u.id, "admin")}
                        />
                      ) : (
                        <RowAction
                          label="Remove admin"
                          confirm={{ title: `Remove admin from ${u.email}?`, description: "They become a normal quiz creator." }}
                          run={setUserRoleAction.bind(null, u.id, "user")}
                        />
                      )}
                    </div>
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
