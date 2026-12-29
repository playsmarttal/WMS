import { connection, NextResponse } from "next/server";
import { SCREEN_ROLES } from "@/domain/access";
import { activityDetail, activitySummary } from "@/domain/user-activity";
import { withUser } from "@/lib/api-auth";
import { periodSchema } from "@/lib/period";
import { uuid } from "@/lib/validators";

export async function GET(req: Request) {
  await connection();
  const auth = await withUser(req, [...SCREEN_ROLES.users]);
  if (auth instanceof NextResponse) return auth;
  const params = new URL(req.url).searchParams;
  const period = periodSchema.safeParse({ from: params.get("from"), to: params.get("to") });
  if (!period.success) return NextResponse.json({ error: "טווח התאריכים לא תקין" }, { status: 400 });
  const userId = params.get("userId");
  if (userId && !uuid.safeParse(userId).success) {
    return NextResponse.json({ error: "המשתמש לא נמצא" }, { status: 404 });
  }
  try {
    if (!userId) return NextResponse.json(await activitySummary(period.data));
    const detail = await activityDetail(userId, period.data, {
      page: Number(params.get("page")) || 1,
      pageSize: Number(params.get("pageSize")),
    });
    if (!detail) return NextResponse.json({ error: "המשתמש לא נמצא" }, { status: 404 });
    return NextResponse.json(detail);
  } catch (error) {
    console.error("user activity failed", error);
    return NextResponse.json({ error: "לא ניתן להפיק את דוח הפעילות כרגע" }, { status: 500 });
  }
}
