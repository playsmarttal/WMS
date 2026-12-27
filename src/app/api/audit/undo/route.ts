import { connection } from "next/server";
import { NextResponse } from "next/server";
import { SCREEN_ROLES } from "@/domain/access";
import { canUndoAudit } from "@/domain/audit-privilege";
import { undoAuditEvent } from "@/domain/audit-undo";
import { withUser } from "@/lib/api-auth";
import { auditUndoSchema, parseBody } from "@/lib/validators";

export async function POST(req: Request) {
  await connection();
  const auth = await withUser(req, [...SCREEN_ROLES.audit]);
  if (auth instanceof NextResponse) return auth;
  if (!canUndoAudit(auth.user.email)) {
    return NextResponse.json({ error: "אין הרשאה לבטל רשומה" }, { status: 403 });
  }
  try {
    const body = parseBody(auditUndoSchema, await req.json());
    await undoAuditEvent(body.eventId, auth.user.id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    const status = message === "הרשומה לא נמצאה" ? 404 : 400;
    return NextResponse.json({ error: message }, { status });
  }
}
