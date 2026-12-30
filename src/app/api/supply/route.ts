import { connection, NextResponse } from "next/server";
import { canOpenBiView } from "@/domain/bi-views";
import { SCREEN_ROLES } from "@/domain/access";
import { loadSupply, saveExpectedDate, saveLeadTime } from "@/domain/supply-data";
import { withUser } from "@/lib/api-auth";
import { parseBody, supplySchema } from "@/lib/validators";

const forbidden = () => NextResponse.json({ error: "אין הרשאה לתצוגה הזו" }, { status: 403 });

export async function GET(req: Request) {
  await connection();
  const auth = await withUser(req, [...SCREEN_ROLES.bi]);
  if (auth instanceof NextResponse) return auth;
  if (!canOpenBiView(auth.user.roles, "operations")) return forbidden();
  try {
    return NextResponse.json(await loadSupply());
  } catch (error) {
    console.error("supply failed", error);
    return NextResponse.json({ error: "לא ניתן לטעון את זמני האספקה כרגע" }, { status: 500 });
  }
}

export async function POST(req: Request) {
  await connection();
  const auth = await withUser(req, ["admin", "ops", "operations", "purchasing"]);
  if (auth instanceof NextResponse) return auth;
  try {
    const change = parseBody(supplySchema, await req.json());
    if ("productId" in change) await saveLeadTime(change.productId, change.days, auth.user.id);
    else await saveExpectedDate(change.purchaseOrderId, change.expectedOn, auth.user.id);
    return NextResponse.json(await loadSupply());
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Unknown error" }, { status: 400 });
  }
}
