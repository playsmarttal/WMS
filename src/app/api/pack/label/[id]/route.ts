import { connection } from "next/server";
import { NextResponse } from "next/server";
import { getPackTask } from "@/domain/pack";

export async function GET(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  await connection();
  try {
    const { id } = await ctx.params;
    const url = new URL(req.url);
    const task = await getPackTask(id);
    const tracking =
      url.searchParams.get("tracking") ?? task.parcel?.tracking ?? "UNKNOWN";

    const html = `<!doctype html>
<html lang="he" dir="rtl">
<head>
  <meta charset="utf-8" />
  <title>תווית משלוח ${tracking}</title>
  <style>
    body { font-family: Heebo, Arial, sans-serif; padding: 24px; }
    .box { border: 2px solid #111; padding: 16px; max-width: 420px; }
    h1 { margin: 0 0 8px; font-size: 20px; }
    .muted { color: #555; font-size: 14px; }
    .tracking { font-size: 28px; font-weight: 700; margin: 16px 0; letter-spacing: 1px; }
  </style>
</head>
<body>
  <div class="box">
    <h1>PlaySmart · תווית מדומה</h1>
    <div class="muted">הזמנה ${task.externalId}</div>
    <div class="tracking">${tracking}</div>
    <div>${task.recipientName}</div>
    <div>${task.shipStreet} ${task.shipHouseNumber ?? ""}</div>
    <div>${task.shipCity}</div>
    <div class="muted">${task.recipientPhone}</div>
  </div>
  <script>window.print()</script>
</body>
</html>`;

    return new NextResponse(html, {
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 404 });
  }
}
