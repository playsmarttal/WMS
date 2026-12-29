/** The signed-in person behind a warehouse action. There is no stand-in user. */
export function requireActor(userId: string): string {
  if (!userId?.trim()) throw new Error("חסר משתמש מחובר לפעולה");
  return userId;
}
