import { connection } from "next/server";
import { NextResponse } from "next/server";
import { getOrderDetail } from "@/domain/mvp";
import { orderDetailFor } from "@/domain/role-data";
import { withUser } from "@/lib/api-auth";

const ORDER_VIEW_ROLES = [
  "sales",
  "ops",
  "operations",
  "picker",
  "packer",
  "marketing",
  "admin",
];

export async function GET(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  await connection();
  const auth = await withUser(req, ORDER_VIEW_ROLES);
  if (auth instanceof NextResponse) return auth;
  try {
    const { id } = await ctx.params;
    const order = await getOrderDetail(id);
    // Opened from picking or packing: no customer details, whatever the person's role.
    const floor = new URL(req.url).searchParams.get("view") === "floor";
    return NextResponse.json({ order: orderDetailFor(floor ? [] : auth.user.roles, order) });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 404 });
  }
}
