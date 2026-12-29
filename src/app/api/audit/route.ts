import { connection } from "next/server";
import { NextResponse } from "next/server";
import { SCREEN_ROLES } from "@/domain/access";
import { auditFilterOptions, listAudit } from "@/domain/audit";
import { canUndoAudit } from "@/domain/audit-privilege";
import { withUser } from "@/lib/api-auth";

export async function GET(req: Request) {
  await connection();
  const auth = await withUser(req, [...SCREEN_ROLES.audit]);
  if (auth instanceof NextResponse) return auth;
  try {
    const url = new URL(req.url);
    const [result, options] = await Promise.all([
      listAudit({
        action: url.searchParams.get("action") || undefined,
        entityType: url.searchParams.get("entity") || undefined,
        userId: url.searchParams.get("userId") || undefined,
        q: url.searchParams.get("q") || undefined,
        page: Number(url.searchParams.get("page")) || 1,
        pageSize: Number(url.searchParams.get("pageSize")) || undefined,
      }),
      auditFilterOptions(),
    ]);
    return NextResponse.json({
      ...result,
      options,
      canUndo: canUndoAudit(auth.user.email),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
