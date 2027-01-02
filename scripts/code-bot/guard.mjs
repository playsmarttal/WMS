// Decides whether a change made by the code bot may go on. Always run a copy
// that the change could not touch. Usage: node guard.mjs <repository folder>
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

const MAX_FILES = 15;
const MAX_LINES = 800;

const ALLOWED = [/^src\/app\/[\w\-/[\]()]+\.(tsx|css)$/, /^src\/components\/[\w-]+\.tsx$/, /^src\/i18n\/he\.ts$/];

// Sign-in, permissions, users and server code. These need a developer.
const BLOCKED = [
  /^src\/app\/(api|login|account|users|settings|policies)\//,
  /^src\/components\/(session-context|screen-gate|view-as|providers|sign-in-frame|password-input|telegram-connect|notice-people|notification-settings|user-[^/]+)\.tsx$/,
];

// Ways in which a screen file could read secrets, run on the server or send data away.
const BAD_TEXT = [
  [/process\.env/, "reads server settings"],
  [/["'`]@\/(db|modules)\b/, "reads the database"],
  [/["'`](node:|fs|child_process|postgres)/, "uses server tools"],
  [/["'`]use server["'`]/, "runs on the server"],
  [/dangerouslySetInnerHTML|innerHTML|\beval\(|new Function|<script|<iframe/i, "inserts raw code"],
  [/https?:\/\/(?!www\.w3\.org\/)|["'`(]\/\/[a-z0-9]/i, "uses an outside address"],
  [/sendBeacon|WebSocket|EventSource|XMLHttpRequest|document\.cookie|localStorage/, "moves data in an unusual way"],
  [/\b(fetch|sendJson)\s*[(<]|\bimport\s*\(/, "adds a new request to the server"],
  [/@import|url\(/i, "loads an outside style"],
  [/sk-ant-|github_pat_|ghp_|\d{8,10}:AA[\w-]{30}/, "contains a secret"],
];

/** @param {{status:string,path:string,mode:string}[]} files @param {string[]} added @param {number} lines */
export function judge(files, added, lines) {
  if (files.length === 0) return "no change was made";
  if (files.length > MAX_FILES) return `too many files (${files.length})`;
  if (lines > MAX_LINES) return `too many lines (${lines})`;
  for (const { status, path, mode } of files) {
    if (status !== "M" && status !== "A") return `deletes or moves a file: ${path}`;
    if (mode !== "100644") return `not an ordinary file: ${path}`;
    if (!ALLOWED.some((rule) => rule.test(path)) || BLOCKED.some((rule) => rule.test(path))) {
      return `outside the screens the bot may change: ${path}`;
    }
  }
  for (const line of added) {
    const hit = BAD_TEXT.find(([rule]) => rule.test(line));
    if (hit) return hit[1];
  }
  return null;
}

export function read(folder, base = "HEAD") {
  const git = (...args) => execFileSync("git", ["-C", folder, ...args], { encoding: "utf8", maxBuffer: 50_000_000 });
  git("add", "-A");
  const raw = git("diff", "--cached", "--no-renames", "--raw", "-z", base).split("\0");
  const files = [];
  for (let i = 0; i + 1 < raw.length; i += 2) {
    const [, mode, , , status] = raw[i].split(" ");
    files.push({ mode, status, path: raw[i + 1] });
  }
  const patch = git("diff", "--cached", "--no-renames", "--no-ext-diff", "--no-textconv", "-U0", base).split("\n");
  const added = [];
  let removed = 0;
  let inHunk = false;
  for (const line of patch) {
    if (line.startsWith("diff --git ")) inHunk = false;
    else if (line.startsWith("@@")) inHunk = true;
    else if (inHunk && line.startsWith("+")) added.push(line.slice(1));
    else if (inHunk && line.startsWith("-")) removed += 1;
  }
  return { files, added, lines: added.length + removed };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const { files, added, lines } = read(process.argv[2]);
  const problem = judge(files, added, lines);
  if (problem) {
    console.error(`GUARD: ${problem}`);
    process.exit(1);
  }
  console.log(JSON.stringify(files.map((file) => file.path)));
}
