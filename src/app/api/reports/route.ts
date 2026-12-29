import { connection, NextResponse } from "next/server";
import { SCREEN_ROLES } from "@/domain/access";
import { loadReport } from "@/domain/report-data";
import { withUser } from "@/lib/api-auth";
import { periodSchema } from "@/lib/period";

export async function GET(req: Request) {
  await connection();
  const auth = await withUser(req, [...SCREEN_ROLES.reports]);
  if (auth instanceof NextResponse) return auth;
  const period = periodSchema.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!period.success) return NextResponse.json({ error: "טווח התאריכים לא תקין" }, { status: 400 });
  try {
    return NextResponse.json(await loadReport(period.data));
  } catch (error) {
    console.error("report failed", error);
    return NextResponse.json({ error: "לא ניתן להפיק את הדוח כרגע" }, { status: 500 });
  }
}
