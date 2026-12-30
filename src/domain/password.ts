import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

export const PASSWORD_MIN = 12;
export const PASSWORD_MAX = 128;

// About 32 MB for each check, so a few people can sign in at once on a small server.
const COST = { N: 2 ** 15, r: 8, p: 3 };
const KEY_BYTES = 32;

function derive(password: string, salt: Buffer, cost: typeof COST): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    // The same letters can be stored in two ways. NFKC makes them equal.
    scrypt(password.normalize("NFKC"), salt, KEY_BYTES, { ...cost, maxmem: 64 * 1024 * 1024 }, (error, key) =>
      error ? reject(error) : resolve(key),
    );
  });
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await derive(password, salt, COST);
  return ["scrypt", COST.N, COST.r, COST.p, salt.toString("base64url"), key.toString("base64url")].join("$");
}

export async function checkPassword(password: string, stored: string): Promise<boolean> {
  const [kind, n, r, p, salt, key] = stored.split("$");
  if (kind !== "scrypt" || !salt || !key) return false;
  const expected = Buffer.from(key, "base64url");
  const actual = await derive(password, Buffer.from(salt, "base64url"), { N: Number(n), r: Number(r), p: Number(p) });
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

let decoy: Promise<string> | null = null;

/** Takes as long as a real check, so timing does not reveal which accounts exist. */
export async function wasteOneCheck(password: string): Promise<void> {
  decoy ??= hashPassword(randomBytes(16).toString("hex"));
  await checkPassword(password, await decoy);
}

const COMMON = ["password", "qwerty", "123456", "111111", "abcdef", "letmein", "welcome", "playsmart", "סיסמה"];

/** Length matters most. Returns why a password is refused, or null. */
export function passwordProblem(password: string, about: { name: string; email: string; username?: string | null }) {
  if (password.length < PASSWORD_MIN) return `הסיסמה צריכה להכיל לפחות ${PASSWORD_MIN} תווים`;
  if (password.length > PASSWORD_MAX) return `הסיסמה יכולה להכיל עד ${PASSWORD_MAX} תווים`;
  const plain = password.toLowerCase();
  if (new Set(plain).size < 5) return "הסיסמה חוזרת על אותם תווים";
  const personal = [about.email.split("@")[0], about.username ?? "", ...about.name.split(/\s+/)]
    .map((part) => part.toLowerCase())
    .filter((part) => part.length >= 4);
  // A known word is fine inside a long phrase, but not when it is most of the password.
  const weak = [...COMMON, ...personal].find((word) => plain.includes(word) && plain.length - word.length < 8);
  return weak ? "הסיסמה קלה לניחוש. מומלץ משפט של כמה מילים" : null;
}
