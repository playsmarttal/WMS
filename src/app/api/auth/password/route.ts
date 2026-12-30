import { connection } from "next/server";
import { signInWithPassword } from "@/domain/sign-in";
import { signedIn, signInFailure } from "@/lib/session-response";
import { passwordSignInSchema } from "@/lib/validators";

export async function POST(req: Request) {
  await connection();
  try {
    const { login, password } = passwordSignInSchema.parse(await req.json());
    return await signedIn(await signInWithPassword(login, password));
  } catch (error) {
    return signInFailure(error);
  }
}
