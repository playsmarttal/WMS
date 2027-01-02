import { z } from "zod";
import { REPO } from "./config";

export type Action = "build" | "trial" | "stage" | "unstage";

async function call(token: string, method: string, path: string, body?: unknown): Promise<unknown> {
  const response = await fetch(`https://api.github.com/repos/${REPO}${path}`, {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      accept: "application/vnd.github+json",
      "x-github-api-version": "2022-11-28",
      ...(body ? { "content-type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(20_000),
  });
  if (response.status === 404 && method === "DELETE") return null;
  if (!response.ok) throw new Error(`GitHub ${method} ${path.split("?")[0]}: ${response.status}`);
  return response.status === 204 ? null : response.json();
}

export async function openTask(token: string, title: string, body: string): Promise<number> {
  return z.object({ number: z.number() }).parse(await call(token, "POST", "/issues", { title, body })).number;
}

export const updateTask = (token: string, issue: number, fields: { title?: string; body?: string; state?: "closed" }) =>
  call(token, "PATCH", `/issues/${issue}`, fields);

/** Adding the label starts the work, so an old one is taken off first. */
export async function start(token: string, issue: number, action: Action) {
  await call(token, "DELETE", `/issues/${issue}/labels/bot:${action}`);
  await call(token, "POST", `/issues/${issue}/labels`, { labels: [`bot:${action}`] });
}

export const markOnTrial = (token: string, issue: number, on: boolean) =>
  on
    ? call(token, "POST", `/issues/${issue}/labels`, { labels: ["on-trial"] })
    : call(token, "DELETE", `/issues/${issue}/labels/on-trial`);

const shot = z.object({ url: z.string().startsWith("https://raw.githubusercontent.com/"), screen: z.string(), device: z.string(), same: z.boolean() });
const deployed = <K extends string>(kind: K) =>
  z.object({ kind: z.literal(kind), ok: z.boolean(), live: z.boolean(), conflicts: z.array(z.number()) });
const resultSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("built"),
    summary: z.string(),
    screens: z.array(z.string()),
    files: z.array(z.string()),
    shots: z.array(shot),
  }),
  deployed("trial"),
  deployed("stage"),
  deployed("unstage"),
  z.object({ kind: z.literal("failed"), action: z.enum(["build", "trial", "stage", "unstage"]), step: z.string(), log: z.string() }),
]);
export type Result = z.infer<typeof resultSchema>;

const commentSchema = z.array(
  z.object({ id: z.number(), user: z.object({ login: z.string() }).nullable(), body: z.string().nullable() }),
);

/** Results written by our own workflow. The repository is public, so anyone else's comments are ignored. */
export function readResults(comments: z.infer<typeof commentSchema>, after: number): { id: number; result: Result }[] {
  return comments
    .filter((comment) => comment.id > after && comment.user?.login === "github-actions[bot]")
    .flatMap((comment) => {
      const json = /^<!-- code-bot -->\s*```json\n([\s\S]*?)\n```/.exec(comment.body ?? "")?.[1];
      if (!json) return [];
      try {
        const parsed = resultSchema.safeParse(JSON.parse(json));
        return parsed.success ? [{ id: comment.id, result: parsed.data }] : [];
      } catch {
        return [];
      }
    })
    .sort((a, b) => a.id - b.id);
}

export async function newResults(token: string, issue: number, after: number) {
  const all: z.infer<typeof commentSchema> = [];
  for (let page = 1; page <= 10; page += 1) {
    const rows = commentSchema.parse(await call(token, "GET", `/issues/${issue}/comments?per_page=100&page=${page}`));
    all.push(...rows);
    if (rows.length < 100) break;
  }
  return readResults(all, after);
}
