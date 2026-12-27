import { desc, inArray } from "drizzle-orm";
import { connection } from "next/server";
import { NextResponse } from "next/server";
import { getDb } from "@/db";
import { orderStatusHistory } from "@/db/schema";
import { SCREEN_ROLES } from "@/domain/access";
import {
  buildThroughputBuckets,
  isThroughputResolution,
  type ThroughputUnit,
} from "@/domain/throughput";
import { withUser } from "@/lib/api-auth";

const DONE = ["labeled", "handed_over", "handed_to_carrier"] as const;

export async function GET(req: Request) {
  await connection();
  const auth = await withUser(req, [...SCREEN_ROLES.ops]);
  if (auth instanceof NextResponse) return auth;
  try {
    const url = new URL(req.url);
    const unit = url.searchParams.get("unit") === "days" ? "days" : "hours";
    const step = Number(url.searchParams.get("step") ?? "1");
    if (!isThroughputResolution(unit, step)) {
      return NextResponse.json({ error: "Invalid throughput step" }, { status: 400 });
    }
    const db = getDb();
    const rows = await db
      .select({ createdAt: orderStatusHistory.createdAt })
      .from(orderStatusHistory)
      .where(inArray(orderStatusHistory.status, [...DONE]))
      .orderBy(desc(orderStatusHistory.createdAt))
      .limit(2000);
    const buckets = buildThroughputBuckets(
      rows.map((row) => row.createdAt),
      unit as ThroughputUnit,
      step,
    );
    return NextResponse.json({ unit, step, buckets });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
