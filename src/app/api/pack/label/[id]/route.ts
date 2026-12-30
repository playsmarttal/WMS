import { connection } from "next/server";
import { NextResponse } from "next/server";
import { SCREEN_ROLES } from "@/domain/access";
import { getPackTask } from "@/domain/pack";
import { withUser } from "@/lib/api-auth";
import { escapeHtml } from "@/lib/security";

export async function GET(
  req: Request,
  ctx: { params: Promise<{ id: string }> },
) {
  await connection();
  const auth = await withUser(req, [...SCREEN_ROLES.pack], { qa: false });
  if (auth instanceof NextResponse) return auth;
  try {
    const { id } = await ctx.params;
    const url = new URL(req.url);
    const task = await getPackTask(id);
    const tracking = escapeHtml(
      url.searchParams.get("tracking") ?? task.parcel?.tracking ?? "UNKNOWN",
    );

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
    <div class="muted">הזמנה ${escapeHtml(task.externalId)}</div>
    <div class="tracking">${tracking}</div>
    <div>${escapeHtml(task.recipientName)}</div>
    <div>${escapeHtml(task.shipStreet)} ${escapeHtml(task.shipHouseNumber ?? "")}</div>
    <div>${escapeHtml(task.shipCity)}</div>
    <div class="muted">${escapeHtml(task.recipientPhone)}</div>
  </div>
  <script>window.print()</script>
</body>
</html>`;

    return new NextResponse(html, {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 404 });
  }
}
