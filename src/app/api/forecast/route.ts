import { connection, NextResponse } from "next/server";
import { SCREEN_ROLES } from "@/domain/access";
import { stockForecast } from "@/domain/forecast-data";
import { withUser } from "@/lib/api-auth";
import { forecastQuerySchema } from "@/lib/validators";

export async function GET(req: Request) {
  await connection();
  const auth = await withUser(req, [...SCREEN_ROLES.forecast]);
  if (auth instanceof NextResponse) return auth;
  const query = forecastQuerySchema.safeParse(Object.fromEntries(new URL(req.url).searchParams));
  if (!query.success) return NextResponse.json({ error: "פרמטרים לא תקינים לתחזית" }, { status: 400 });
  try {
    return NextResponse.json(await stockForecast(query.data));
  } catch (error) {
    console.error("forecast failed", error);
    return NextResponse.json({ error: "לא ניתן לחשב את התחזית כרגע" }, { status: 500 });
  }
}
