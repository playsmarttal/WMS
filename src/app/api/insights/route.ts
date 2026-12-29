import { connection, NextResponse } from "next/server";
import { SCREEN_ROLES } from "@/domain/access";
import { canOpenBiView } from "@/domain/bi-views";
import { salesInsights } from "@/domain/insights-data";
import { withUser } from "@/lib/api-auth";
import { insightsQuerySchema } from "@/lib/validators";

export async function GET(req: Request) {
  await connection();
  const auth = await withUser(req, [...SCREEN_ROLES.bi]);
  if (auth instanceof NextResponse) return auth;
  const query = insightsQuerySchema.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!query.success) return NextResponse.json({ error: "פרמטרים לא תקינים" }, { status: 400 });
  if (!canOpenBiView(auth.user.roles, query.data.view)) {
    return NextResponse.json({ error: "אין הרשאה לתצוגה הזו" }, { status: 403 });
  }
  try {
    return NextResponse.json(await salesInsights(query.data));
  } catch (error) {
    console.error("insights failed", error);
    return NextResponse.json({ error: "לא ניתן לחשב את הנתונים כרגע" }, { status: 500 });
  }
}
