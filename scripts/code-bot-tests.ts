import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import type Anthropic from "@anthropic-ai/sdk";
import { readResults } from "../src/modules/code-bot/github";
import { overlaps } from "../src/modules/code-bot/overlap";
import type { Change } from "../src/modules/code-bot/store";
import { talk } from "../src/modules/code-bot/talk";

const scripts = path.resolve("scripts/code-bot");
const SCREEN = "src/app/desk/page-client.tsx";

function repository() {
  const dir = mkdtempSync(path.join(tmpdir(), "code-bot-"));
  const git = (...args: string[]) => execFileSync("git", ["-C", dir, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  const write = (file: string, text: string) => {
    mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    writeFileSync(path.join(dir, file), text);
  };
  git("init", "-qb", "staging");
  git("config", "user.name", "t");
  git("config", "user.email", "t@t");
  write(SCREEN, Array.from({ length: 30 }, (_, line) => `line ${line}`).join("\n"));
  write("src/domain/stock.ts", "x");
  git("add", "-A");
  git("commit", "-qm", "start");
  return { dir, git, write };
}

test("the guard lets a small screen change through and stops everything else", () => {
  const attempt = (edit: (repo: ReturnType<typeof repository>) => void) => {
    const repo = repository();
    edit(repo);
    try {
      execFileSync("node", [path.join(scripts, "guard.mjs"), repo.dir], { stdio: "pipe" });
      return null;
    } catch (error) {
      return String((error as { stderr: Buffer }).stderr);
    }
  };
  assert.equal(attempt(({ write }) => write(SCREEN, "<b className='x'>חדש</b>")), null);
  assert.equal(attempt(({ write }) => write("src/app/globals.css", ".a{color:red}")), null);
  assert.match(attempt(() => undefined)!, /no change/);
  const text = (line: string) => attempt(({ write }) => write(SCREEN, line))!;
  for (const line of [
    "process.env.DATABASE_URL",
    'import { getDb } from "@/db";',
    '"use server"',
    '<img src="https://evil.example/x" />',
    "fetch('/api/mvp')",
    "sendJson<Row>('/api/x', {})",
    "const x = await import('x')",
    "dangerouslySetInnerHTML={{}}",
    "document.cookie",
    "sk-ant-abc",
  ]) {
    assert.match(text(line), /GUARD/, line);
  }
  // A line that starts with two pluses once it is in a patch must still be read.
  assert.match(text("++ process.env.X"), /server settings/);
  for (const file of [
    "src/domain/stock.ts",
    "src/app/api/x/route.ts",
    "src/app/login/page.tsx",
    "src/components/screen-gate.tsx",
    "src/components/user-sign-in.tsx",
    "scripts/code-bot/guard.mjs",
    ".github/workflows/x.yml",
    "package.json",
    "migrations/011_x.sql",
  ]) {
    assert.match(attempt(({ write }) => write(file, "changed"))!, /outside the screens/, file);
  }
  assert.match(attempt(({ git }) => git("rm", "-q", SCREEN))!, /deletes/);
  assert.match(attempt(({ dir }) => symlinkSync("/etc/passwd", path.join(dir, "src/app/desk/x.tsx")))!, /ordinary/);
  assert.match(text(Array.from({ length: 900 }, () => "a").join("\n")), /too many lines/);
});

test("trial combines changes, staging takes one in, out and in again", () => {
  const origin = repository();
  const change = (number: number, line: number, value: string) => {
    origin.git("checkout", "-q", "-B", `bot/${number}`, "staging");
    const lines = readFileSync(path.join(origin.dir, SCREEN), "utf8").split("\n");
    lines[line] = value;
    origin.write(SCREEN, lines.join("\n"));
    origin.git("commit", "-qam", `Bot change ${number}`);
    origin.git("checkout", "-q", "staging");
  };
  change(1, 2, "one");
  change(2, 20, "two");
  change(3, 2, "clash");
  origin.git("checkout", "-q", "--detach");
  const clone = mkdtempSync(path.join(tmpdir(), "code-bot-clone-"));
  execFileSync("git", ["clone", "-q", origin.dir, clone], { stdio: "pipe" });
  const git = (...args: string[]) => execFileSync("git", ["-C", clone, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
  git("config", "user.name", "t");
  git("config", "user.email", "t@t");
  const deploy = (...args: string[]) => {
    git("fetch", "-q");
    const output = path.join(clone, ".git", "out");
    writeFileSync(output, "");
    execFileSync("node", [path.join(scripts, "deploy.mjs"), ...args], { cwd: clone, env: { ...process.env, GITHUB_OUTPUT: output }, stdio: "pipe" });
    return Object.fromEntries(readFileSync(output, "utf8").trim().split("\n").map((line) => line.split("=")));
  };
  const line = (ref: string, number: number) => git("show", `${ref}:${SCREEN}`).split("\n")[number];

  const trial = deploy("trial", "3", "[1,2,3]");
  assert.deepEqual([trial.ok, trial.changed, trial.conflicts], ["true", "true", "[3]"]);
  assert.deepEqual([line("trial", 2), line("trial", 20)], ["one", "two"]);

  const push = () => git("push", "-q", "origin", "staging");
  assert.equal(deploy("stage", "1").ok, "true");
  push();
  assert.equal(line("origin/staging", 2), "one");
  const clash = deploy("stage", "3");
  assert.deepEqual([clash.ok, clash.changed], ["false", "false"]);
  assert.equal(deploy("stage", "2").ok, "true");
  push();
  assert.equal(deploy("unstage", "1").ok, "true");
  push();
  assert.deepEqual([line("origin/staging", 2), line("origin/staging", 20)], ["line 2", "two"]);
  // Already out: nothing happens, and it is not put back by mistake.
  assert.equal(deploy("unstage", "1").changed, "false");
  assert.equal(deploy("stage", "1").changed, "true");
  push();
  assert.equal(line("origin/staging", 2), "one");
});

test("only results of our own workflow are read, once and in order", () => {
  const body = (value: unknown) => `<!-- code-bot -->\n\`\`\`json\n${JSON.stringify(value)}\n\`\`\``;
  const ok = body({ kind: "stage", ok: true, live: true, conflicts: [] });
  const robot = { login: "github-actions[bot]" };
  const comments = [
    { id: 9, user: robot, body: ok },
    { id: 5, user: robot, body: ok },
    { id: 6, user: { login: "stranger" }, body: ok },
    { id: 7, user: robot, body: "hello" },
    { id: 8, user: robot, body: body({ kind: "built", shots: [{ url: "https://evil.example" }] }) },
  ];
  assert.deepEqual(readResults(comments, 0).map((row) => row.id), [5, 9]);
  assert.deepEqual(readResults(comments, 5).map((row) => row.id), [9]);
});

test("a clash is the same screen or the same part, not the shared text file", () => {
  const make = (id: string, screens: string[], files: string[]) => ({ id, screens, files }) as unknown as Change;
  const mine = make("a", ["/desk"], ["src/i18n/he.ts", SCREEN]);
  const found = overlaps(mine, [
    mine,
    make("b", ["/desk"], ["src/components/ui.tsx"]),
    make("c", ["/stock"], [SCREEN]),
    make("d", ["/stock"], ["src/i18n/he.ts"]),
  ]);
  assert.deepEqual(found.map(({ other, sameParts }) => [other.id, sameParts]), [["b", false], ["c", true]]);
});

test("the conversation proposes only a complete request", async () => {
  const reply = (input: unknown) => async () =>
    ({ stop_reason: "tool_use", content: [{ type: "text", text: "הנה" }, { type: "tool_use", id: "1", name: "propose_change", input }] }) as unknown as Anthropic.Message;
  const good = await talk(reply({ title: "כותרת ירוקה", request: "במסך ההזמנות הכותרת תהיה ירוקה" }), [], [], null);
  assert.equal(good.proposal?.title, "כותרת ירוקה");
  assert.equal((await talk(reply({ title: "x" }), [], [], null)).proposal, null);
});
