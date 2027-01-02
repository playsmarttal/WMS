// Puts approved changes on the trial site, or one change on and off staging.
// Usage: node deploy.mjs <trial|stage|unstage> <issue> [issues on trial, as JSON]
// Works on local branches only. The workflow checks the result and then pushes it.
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";

const [action, issueText, trialJson = "[]"] = process.argv.slice(2);
const issue = Number(issueText);
if (!Number.isInteger(issue)) throw new Error("bad issue number");

const run = (...args) => execFileSync("git", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const works = (...args) => {
  try {
    run(...args);
    return true;
  } catch {
    return false;
  }
};
const out = (name, value) => appendFileSync(process.env.GITHUB_OUTPUT ?? "/dev/stdout", `${name}=${value}\n`);

/** One commit per change, so it can be taken out and put back. */
function add(number) {
  const branch = `origin/bot/${number}`;
  if (!works("rev-parse", "--verify", branch)) return "missing";
  if (!works("merge", "--squash", branch)) {
    run("reset", "--hard", "HEAD");
    return "conflict";
  }
  if (works("diff", "--cached", "--quiet")) return "same";
  run("commit", "-m", `Bot change ${number}\n\nBot-Change: ${number}`);
  return "added";
}

if (action === "trial") {
  run("checkout", "-B", "trial", "origin/staging");
  const conflicts = JSON.parse(trialJson).map(Number).sort((a, b) => a - b).filter((number) => ["conflict", "missing"].includes(add(number)));
  out("branch", "trial");
  out("conflicts", JSON.stringify(conflicts));
  out("ok", "true");
} else {
  run("checkout", "-B", "staging", "origin/staging");
  out("branch", "staging");
  let ok;
  if (action === "stage") {
    ok = ["added", "same"].includes(add(issue));
  } else {
    // The newest commit that put this change in, unless it was already taken out.
    const [hash, kind] = run("log", "-1", "--format=%H %(trailers:key=Bot-Change-Removed,valueonly,separator=%x2C)", "-E", `--grep=^Bot-Change(-Removed)?: ${issue}$`).split(" ");
    ok = true;
    if (hash && !kind) {
      ok = works("revert", "--no-commit", hash);
      if (ok) run("commit", "-m", `Remove bot change ${issue}\n\nBot-Change-Removed: ${issue}`);
      else {
        works("revert", "--abort");
        run("reset", "--hard", "origin/staging");
      }
    }
  }
  out("conflicts", ok ? "[]" : JSON.stringify([issue]));
  out("ok", String(ok));
}
out("changed", String(run("rev-parse", "HEAD^{tree}") !== (works("rev-parse", "--verify", `origin/${action === "trial" ? "trial" : "staging"}`) ? run("rev-parse", `origin/${action === "trial" ? "trial" : "staging"}^{tree}`) : "")));
