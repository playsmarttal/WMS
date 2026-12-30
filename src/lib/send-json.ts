import { he } from "@/i18n/he";
import { humanError } from "@/lib/human-error";

/** Sends JSON and returns the answer. A refusal is thrown with a message people can read. */
export async function sendJson<T = unknown>(url: string, body: unknown = {}, method = "POST"): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error(he.common.error);
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw new Error(humanError(data?.error ?? he.common.error));
  return data as T;
}

export const messageOf = (cause: unknown) => (cause instanceof Error ? cause.message : he.common.error);
