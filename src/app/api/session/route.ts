import { connection } from "next/server";
import { NextResponse } from "next/server";
import {
  SESSION_COOKIE,
  listActiveUsers,
  resolveUser,
  userFromRequest,
} from "@/domain/session";
import { parseBody, sessionSwitchSchema } from "@/lib/validators";

export async function GET(req: Request) {
  await connection();
  try {
    const user = await userFromRequest(req);
    const users = await listActiveUsers();
    return NextResponse.json({ user, users });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: Request) {
  await connection();
  try {
    const body = parseBody(sessionSwitchSchema, await req.json());
    const user = await resolveUser(body.email);
    const res = NextResponse.json({ user });
    res.cookies.set(SESSION_COOKIE, user.email, {
      path: "/",
      sameSite: "lax",
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      maxAge: 60 * 60 * 24 * 30,
    });
    return res;
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
