import { connection, NextResponse } from "next/server";
import { pageSizesOf, savePageSizes } from "@/domain/user-details";
import { withAccount } from "@/lib/account-auth";
import { readPageSizes } from "@/lib/page-sizes";
import { signInFailure } from "@/lib/session-response";
import { pageSizesSchema, parseBody } from "@/lib/validators";

/** A person's own table choices. They change nothing in the warehouse, so every role may save them. */
export async function GET(req: Request) {
  await connection();
  try {
    const { user } = await withAccount(req);
    return NextResponse.json(await pageSizesOf(user.id));
  } catch (error) {
    return signInFailure(error);
  }
}

export async function PUT(req: Request) {
  await connection();
  try {
    const { user } = await withAccount(req);
    const sizes = readPageSizes(parseBody(pageSizesSchema, await req.json()));
    await savePageSizes(user.id, sizes);
    return NextResponse.json(sizes);
  } catch (error) {
    return signInFailure(error);
  }
}
