import { connection } from "next/server";
import { NextResponse } from "next/server";
import { completePack, CourierError } from "@/domain/pack";
import { SCREEN_ROLES } from "@/domain/access";
import { withUser } from "@/lib/api-auth";
import { parseBody, packCompleteSchema } from "@/lib/validators";

export async function POST(req: Request) {
  await connection();
  const auth = await withUser(req, [...SCREEN_ROLES.pack]);
  if (auth instanceof NextResponse) return auth;
  try {
    const body = parseBody(packCompleteSchema, await req.json());
    const task = await completePack(body.packTaskId, auth.user.id, {
      simulateCarrierFailure: body.simulateCarrierFailure,
    });
    return NextResponse.json({ task });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json(
      { error: message },
      { status: error instanceof CourierError ? 502 : 400 },
    );
  }
}
