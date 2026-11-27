import { NextResponse } from "next/server";
import { getCurrentUser } from "@/server/auth/session";
import { exportCsv, exportXlsx } from "@/server/services/export-service";
import { uuidSchema } from "@/lib/validation/quiz";

export const dynamic = "force-dynamic";

/** Host-only download of a finished session's results: ?format=csv|xlsx. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) return NextResponse.json({ error: "Invalid session" }, { status: 400 });
  if (!(await getCurrentUser())) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  const format = new URL(req.url).searchParams.get("format") === "xlsx" ? "xlsx" : "csv";
  const out = format === "xlsx" ? await exportXlsx(id) : await exportCsv(id);
  if (!out) return NextResponse.json({ error: "Results not available" }, { status: 404 });
  const type = format === "xlsx" ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" : "text/csv; charset=utf-8";
  return new NextResponse(out.body as BodyInit, {
    headers: { "Content-Type": type, "Content-Disposition": `attachment; filename="${out.filename}"`, "Cache-Control": "no-store" },
  });
}
