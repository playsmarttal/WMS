import { connection, NextResponse } from "next/server";
import { SCREEN_ROLES, type Screen } from "@/domain/access";
import { completedSeries, salesSeries } from "@/domain/series-data";
import { activitySeries } from "@/domain/user-activity";
import { withUser } from "@/lib/api-auth";
import { periodSchema } from "@/lib/period";
import { uuid } from "@/lib/validators";

/** Each chart is open to the roles of the screen that shows it. */
const SCREEN_OF: Record<string, Screen> = { sales: "reports", completed: "ops", activity: "users" };

/** A chart's numbers for any period, down to the hours of one day. */
export async function GET(req: Request) {
  await connection();
  const params = new URL(req.url).searchParams;
  const kind = params.get("kind") ?? "";
  const screen = Object.hasOwn(SCREEN_OF, kind) ? SCREEN_OF[kind] : null;
  const auth = await withUser(req, screen ? [...SCREEN_ROLES[screen]] : ["admin"]);
  if (auth instanceof NextResponse) return auth;
  const period = periodSchema.safeParse({ from: params.get("from"), to: params.get("to") });
  const id = params.get("id");
  if (!screen || !period.success || (id !== null && !uuid.safeParse(id).success) || (kind === "activity" && !id)) {
    return NextResponse.json({ error: "טווח התאריכים לא תקין" }, { status: 400 });
  }
  try {
    if (kind === "completed") return NextResponse.json(await completedSeries(period.data));
    if (kind === "activity") return NextResponse.json(await activitySeries(id!, period.data));
    return NextResponse.json(await salesSeries(period.data, id ?? undefined));
  } catch (error) {
    console.error("chart data failed", error);
    return NextResponse.json({ error: "לא ניתן להפיק את הנתונים כרגע" }, { status: 500 });
  }
}
