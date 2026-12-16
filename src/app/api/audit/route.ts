import { connection } from "next/server";
import { NextResponse } from "next/server";
import { SCREEN_ROLES } from "@/domain/access";
import { auditFilterOptions, listAudit, parseCustomAuditParam } from "@/domain/audit";
import { withUser } from "@/lib/api-auth";

export async function GET(req: Request) {
  await connection();
  const auth = await withUser(req, [...SCREEN_ROLES.audit]);
  if (auth instanceof NextResponse) return auth;
  try {
    const url = new URL(req.url);
    const [events, options] = await Promise.all([
      listAudit({
        action: url.searchParams.get("action") || undefined,
        entityType: url.searchParams.get("entity") || undefined,
        userId: url.searchParams.get("userId") || undefined,
        q: url.searchParams.get("q") || undefined,
        custom: url.searchParams
          .getAll("custom")
          .map(parseCustomAuditParam)
          .filter((item): item is NonNullable<typeof item> => item !== null),
      }),
      auditFilterOptions(),
    ]);
    return NextResponse.json({ events, options });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
