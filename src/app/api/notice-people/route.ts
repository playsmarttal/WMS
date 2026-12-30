import { connection, NextResponse } from "next/server";
import { listNoticePeople, removeNoticePerson, saveNoticePerson } from "@/domain/notice-people";
import { withUser } from "@/lib/api-auth";
import { noticePersonSchema, parseBody, removeNoticePersonSchema } from "@/lib/validators";

const failed = (error: unknown) =>
  NextResponse.json({ error: error instanceof Error ? error.message : "Unknown error" }, { status: 400 });

export async function GET(req: Request) {
  await connection();
  const auth = await withUser(req, ["admin"], { qa: false });
  if (auth instanceof NextResponse) return auth;
  try {
    return NextResponse.json(await listNoticePeople());
  } catch (error) {
    return failed(error);
  }
}

export async function POST(req: Request) {
  await connection();
  const auth = await withUser(req, ["admin"]);
  if (auth instanceof NextResponse) return auth;
  try {
    await saveNoticePerson(parseBody(noticePersonSchema, await req.json()), auth.user.id);
    return NextResponse.json(await listNoticePeople());
  } catch (error) {
    return failed(error);
  }
}

export async function DELETE(req: Request) {
  await connection();
  const auth = await withUser(req, ["admin"]);
  if (auth instanceof NextResponse) return auth;
  try {
    await removeNoticePerson(parseBody(removeNoticePersonSchema, await req.json()).userId, auth.user.id);
    return NextResponse.json(await listNoticePeople());
  } catch (error) {
    return failed(error);
  }
}
