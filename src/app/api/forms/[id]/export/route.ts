import { NextResponse } from "next/server";
import { getCurrentUser } from "@/server/auth/session";
import { uuidSchema } from "@/lib/validation/quiz";
import { exportFormCsv, exportFormXlsx } from "@/server/services/form-service";

export const dynamic = "force-dynamic";

/** Creator-only download of a form/poll's responses: ?format=csv|xlsx. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) return NextResponse.json({ error: "Invalid form" }, { status: 400 });
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Sign in required" }, { status: 401 });

  const format = new URL(req.url).searchParams.get("format") === "xlsx" ? "xlsx" : "csv";
  const out = format === "xlsx" ? await exportFormXlsx(id, user.id) : await exportFormCsv(id, user.id);
  if (!out) return NextResponse.json({ error: "Responses not available" }, { status: 404 });

  const type = format === "xlsx" ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" : "text/csv; charset=utf-8";
  return new NextResponse(out.body as BodyInit, {
    headers: { "Content-Type": type, "Content-Disposition": `attachment; filename="${out.filename}"`, "Cache-Control": "no-store" },
  });
}
