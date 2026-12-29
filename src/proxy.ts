import { NextResponse, type NextRequest } from "next/server";
import { isForeignChange } from "@/lib/foreign-origin";
import { clientAddress, createRateLimiter } from "@/lib/rate-limit";

// A whole warehouse shares one internet address, so these are per site, not per
// person. They leave room for many people scanning quickly and stop floods.
const requests = createRateLimiter({ limit: 1200, windowMs: 60_000 });
const signIns = createRateLimiter({ limit: 60, windowMs: 60_000 });

function isSignIn(req: NextRequest): boolean {
  const { pathname } = req.nextUrl;
  return pathname.startsWith("/api/auth/") || (pathname === "/api/session" && req.method === "POST");
}

export function proxy(req: NextRequest) {
  if (req.nextUrl.pathname === "/api/health") return NextResponse.next();
  if (isForeignChange(req)) {
    return NextResponse.json({ error: "הבקשה הגיעה מאתר אחר ונחסמה" }, { status: 403 });
  }
  const address = clientAddress(req.headers);
  const verdict = isSignIn(req) ? signIns(address) : requests(address);
  if (!verdict.ok) {
    return NextResponse.json(
      { error: "יותר מדי בקשות. נסו שוב בעוד רגע." },
      { status: 429, headers: { "Retry-After": String(verdict.retryAfter) } },
    );
  }
  return NextResponse.next();
}

export const config = { matcher: "/api/:path*" };
