import type { CodeChangeStatus } from "@/db/schema";
import { recordAudit } from "@/domain/audit";
import { sendPictures, sendText, type Button } from "@/modules/agent/telegram";
import { LEVELS, TRIAL_URL, type CodeBotConfig } from "./config";
import { markOnTrial, newResults, openTask, start, updateTask, type Action, type Result } from "./github";
import { overlaps } from "./overlap";
import { SCREENS, screenNames } from "./screens";
import * as store from "./store";
import type { Change } from "./store";
import { HOLD_CHOICES, say } from "./text";

const BUILDS_A_DAY = 6;
const HOUR = 3_600_000;
/** Longer than any step can take in GitHub, so what is still open then has failed. */
const STALE_MS = 90 * 60_000;

const BUTTON = {
  go: "אישור",
  fix: "לתקן",
  no: "לבטל",
  again: "לנסות שוב",
  try: "לנסות באתר הניסוי",
  st: "להעביר לאתר הבדיקות",
  done: "סיימתי, להוריד",
  more: "עוד יום",
  keep: "להשאיר לגרסה",
} as const;

export const buttons = (change: Pick<Change, "id">, ...actions: (keyof typeof BUTTON)[]): Button[] =>
  actions.map((action) => ({ text: BUTTON[action], data: `${action}:${change.id}` }));

const stagingUrl = () => process.env.RENDER_EXTERNAL_URL?.trim() || "https://playsmart-wms-staging.onrender.com";

async function tell(config: CodeBotConfig, userId: string, text: string, choices: Button[] = []) {
  const chat = await store.chatOf(userId);
  if (!chat) return;
  await sendText(config.botToken, chat, text, choices).catch((error) => console.error("code bot message was not sent", error));
}

/** Starts a step in GitHub. When that fails, the change goes back to where it was. */
async function launch(config: CodeBotConfig, change: Change, action: Action, from: CodeChangeStatus, back: CodeChangeStatus) {
  try {
    await start(config.githubToken, change.issue!, action);
    return true;
  } catch (error) {
    console.error(`code bot could not start ${action}`, error instanceof Error ? error.message : error);
    await store.move(change.id, [from], back);
    await tell(config, change.userId, say.deployFailed(change.title));
    return false;
  }
}

const resting = (change: Change): CodeChangeStatus => (change.onTrial ? "trial" : "ready");

async function overlapNote(change: Change) {
  const found = overlaps(change, await store.changesIn(store.ACTIVE));
  return found.length > 0 ? say.overlap(found) : "";
}

// ---- Build ----

const taskBody = (change: Change, log = "") =>
  `${change.request}${log ? `\n\n---\nThe last attempt did not pass the automatic checks. Do the request again and avoid this:\n\n${log}` : ""}`;

export async function approve(config: CodeBotConfig, approved: Change): Promise<string> {
  if ((await store.buildsToday(approved.userId)) >= BUILDS_A_DAY) return say.tooMany;
  const change = await store.mergeFix(approved);
  if (!change) return say.moved;
  const from = ["draft", "ready", "trial", "failed"] as const;
  if (!(await store.move(change.id, from, "building", { tries: 0, error: null }))) return say.moved;
  try {
    if (change.issue) {
      await updateTask(config.githubToken, change.issue, { title: change.title, body: taskBody(change) });
    } else {
      change.issue = await openTask(config.githubToken, change.title, taskBody(change));
      await store.update(change.id, { issue: change.issue });
    }
  } catch (error) {
    console.error("code bot could not open the task", error instanceof Error ? error.message : error);
    await store.move(change.id, ["building"], "failed");
    await tell(config, change.userId, say.failed, buttons(change, "again", "no"));
    return "";
  }
  await recordAudit({ userId: change.userId, action: "code_change", entityType: "code_change", entityId: change.id, detail: change.title });
  return (await launch(config, change, "build", "building", "failed")) ? say.building : "";
}

async function built(config: CodeBotConfig, change: Change, result: Extract<Result, { kind: "built" }>) {
  const screens = result.screens.filter((screen) => screen in SCREENS);
  const fields = { screens, files: result.files, summary: result.summary.slice(0, 1200), error: null };
  if (!(await store.move(change.id, ["building"], "ready", fields))) return;
  const ready = { ...change, ...fields };
  const chat = await store.chatOf(change.userId);
  if (chat && result.shots.length > 0) {
    const pictures = result.shots.map((shot) => ({
      url: shot.url,
      caption: `${screenNames([shot.screen])}, ${shot.device === "phone" ? "טלפון" : "מחשב"}`,
    }));
    // Without pictures the person can still try the change, so go on.
    await sendPictures(config.botToken, chat, pictures).catch((error) => console.error("code bot pictures were not sent", error));
  }
  const same = result.shots.length > 0 && result.shots.every((shot) => shot.same);
  const note = await overlapNote(ready);
  await tell(config, change.userId, [say.built(ready, same), note].filter(Boolean).join("\n\n"), buttons(change, "try", "fix", "no"));
}

async function buildFailed(config: CodeBotConfig, change: Change, step: string, log: string) {
  if (step === "check" && change.tries === 0 && change.status === "building") {
    await store.update(change.id, { tries: 1 });
    await tell(config, change.userId, say.retrying);
    await updateTask(config.githubToken, change.issue!, { body: taskBody(change, log) });
    await launch(config, change, "build", "building", "failed");
    return;
  }
  if (!(await store.move(change.id, ["building"], "failed", { error: log.slice(-2000) || step }))) return;
  await tell(config, change.userId, say.buildFailed(change.title, step), buttons(change, "fix", "again", "no"));
}

// ---- Trial site ----

export async function toTrial(config: CodeBotConfig, change: Change): Promise<string> {
  if (!(await store.move(change.id, ["ready"], "trial", { onTrial: true }))) return say.moved;
  try {
    await markOnTrial(config.githubToken, change.issue!, true);
    await start(config.githubToken, change.issue!, "trial");
    return say.toTrial;
  } catch (error) {
    console.error("code bot could not start the trial", error instanceof Error ? error.message : error);
    await offTrial(config, change);
    return say.deployFailed(change.title);
  }
}

async function offTrial(config: CodeBotConfig, change: Change) {
  await store.update(change.id, { onTrial: false });
  await store.move(change.id, ["trial"], "ready");
  await markOnTrial(config.githubToken, change.issue!, false).catch(() => undefined);
}

async function trialDone(config: CodeBotConfig, change: Change, result: { live: boolean; conflicts: number[] }) {
  for (const issue of result.conflicts) {
    const left = issue === change.issue ? change : await store.changeByIssue(issue);
    if (!left?.onTrial) continue;
    await offTrial(config, left);
    const others = overlaps(left, await store.changesIn(store.ACTIVE)).filter((found) => found.sameParts || found.screens.length > 0);
    const names = others.map(({ other }) => `"${other.title}" של ${other.person}`).join(", ");
    await tell(config, left.userId, say.trialConflict(names), buttons(left, "fix", "no"));
  }
  if (change.status !== "trial" || result.conflicts.includes(change.issue!)) return;
  const canStage = (await store.levelOf(change.userId)) >= LEVELS.staging;
  await tell(config, change.userId, say.onTrial(TRIAL_URL, result.live, canStage), buttons(change, ...(canStage ? (["st"] as const) : []), "fix", "no"));
}

// ---- Staging: one change at a time ----

export async function askHours(change: Change): Promise<{ text: string; choices: Button[] }> {
  const held = await store.holder();
  const note = [held && say.held(held), await overlapNote(change)].filter(Boolean).join("\n\n");
  return {
    text: say.askHours(note ? `${note}\n\n` : ""),
    choices: HOLD_CHOICES.map(({ hours, label }) => ({ text: label, data: `h${hours}:${change.id}` })),
  };
}

export async function toStaging(config: CodeBotConfig, change: Change, hours: number): Promise<string> {
  const choice = HOLD_CHOICES.find((entry) => entry.hours === hours);
  if (!choice || change.status !== "trial") return say.moved;
  const waiting = await store.changesIn(["queued"]);
  if (waiting.length === 0 && (await store.move(change.id, ["trial"], "staging_start", { stageHours: hours, tries: 0 }))) {
    return (await launch(config, change, "stage", "staging_start", "trial")) ? say.toStage : "";
  }
  if (!(await store.move(change.id, ["trial"], "queued", { stageHours: hours, tries: 0 }))) return say.moved;
  const held = await store.holder();
  return say.queued(held ? say.held(held) : "", waiting.length + 1);
}

/** Gives a free staging site to whoever waited longest. */
async function next(config: CodeBotConfig) {
  for (const change of await store.changesIn(["queued"])) {
    if (!(await store.move(change.id, ["queued"], "staging_start"))) return;
    if (await launch(config, change, "stage", "staging_start", resting(change))) {
      await tell(config, change.userId, say.toStage);
      return;
    }
  }
}

async function staged(config: CodeBotConfig, change: Change, live: boolean) {
  const stageUntil = new Date(Date.now() + (change.stageHours ?? 1) * HOUR);
  if (!(await store.move(change.id, ["staging_start"], "staging", { stageUntil }))) return;
  const now = { ...change, stageUntil, status: "staging" as const };
  const canKeep = (await store.levelOf(change.userId)) >= LEVELS.keep;
  await tell(config, change.userId, say.onStage(now, stagingUrl(), live), buttons(change, "done", "more", ...(canKeep ? (["keep"] as const) : [])));
  for (const keeper of await store.keepers(change.userId)) await tell(config, keeper, say.news(now), buttons(change, "keep", "done"));
}

async function stageFailed(config: CodeBotConfig, change: Change, step: string) {
  if (!(await store.move(change.id, ["staging_start"], resting(change)))) return;
  if (step === "conflict") await tell(config, change.userId, say.stageConflict, buttons(change, "fix", "no"));
  else await tell(config, change.userId, say.deployFailed(change.title), buttons(change, "st", "fix"));
  await next(config);
}

export async function leave(config: CodeBotConfig, change: Change, text: string = say.leaving): Promise<string> {
  if (!change.issue) {
    if (!(await store.move(change.id, ["staging"], "cancelled"))) return say.moved;
    await next(config);
    return say.freed;
  }
  if (!(await store.move(change.id, ["staging"], "staging_end", { tries: 0 }))) return say.moved;
  return (await launch(config, change, "unstage", "staging_end", "staging")) ? text : "";
}

async function left(config: CodeBotConfig, change: Change) {
  if (!(await store.move(change.id, ["staging_end"], resting(change), { stageUntil: null }))) return;
  const again = change.onTrial ? (["st"] as const) : (["try"] as const);
  await tell(config, change.userId, say.left(change.title), buttons(change, ...again, "fix", "no"));
  await next(config);
}

async function leaveFailed(config: CodeBotConfig, change: Change, step: string) {
  if (step !== "conflict" && change.tries < 2) {
    await store.update(change.id, { tries: change.tries + 1 });
    await launch(config, change, "unstage", "staging_end", "staging");
    return;
  }
  if (!(await store.move(change.id, ["staging_end"], "stuck"))) return;
  for (const person of [change.userId, ...(await store.keepers(change.userId))]) await tell(config, person, say.stuck(change.title));
  await next(config);
}

export async function extend(config: CodeBotConfig, change: Change, level: number): Promise<string> {
  const [waiting] = await store.changesIn(["queued"]);
  if (waiting && level < LEVELS.keep) return say.waiting(waiting);
  const stageUntil = new Date(Math.max(Date.now(), change.stageUntil?.getTime() ?? 0) + 24 * HOUR);
  return (await store.move(change.id, ["staging"], "staging", { stageUntil })) ? say.extended(stageUntil) : say.moved;
}

export async function keep(config: CodeBotConfig, change: Change, by: string): Promise<string> {
  if (!change.issue || !(await store.move(change.id, ["staging"], "kept", { onTrial: false }))) return say.moved;
  await markOnTrial(config.githubToken, change.issue, false).catch(() => undefined);
  await updateTask(config.githubToken, change.issue, { state: "closed" }).catch(() => undefined);
  if (by !== change.userId) await tell(config, change.userId, say.kept(change.title));
  await next(config);
  return say.kept(change.title);
}

/** Keeps other changes off staging, for example during release tests. */
export async function hold(userId: string, hours: number): Promise<string> {
  const held = await store.holder();
  if (held) return say.held(held);
  const until = new Date(Date.now() + hours * HOUR);
  const id = await store.draft({ userId, title: "בדיקות גרסה", request: "שמירת אתר הבדיקות" });
  if (await store.move(id, ["draft"], "staging", { stageUntil: until })) return say.holdOn(until);
  const now = await store.holder();
  return now ? say.held(now) : say.failed;
}

// ---- Cancel ----

export async function drop(config: CodeBotConfig, change: Change): Promise<string> {
  if (!(await store.move(change.id, ["draft", "failed", "ready", "trial", "queued"], "cancelled", { onTrial: false }))) return say.moved;
  if (change.issue) {
    try {
      if (change.onTrial) {
        await markOnTrial(config.githubToken, change.issue, false);
        await start(config.githubToken, change.issue, "trial");
      }
      await updateTask(config.githubToken, change.issue, { state: "closed" });
    } catch (error) {
      console.error("code bot could not close the task", error instanceof Error ? error.message : error);
    }
  }
  return say.dropped;
}

// ---- Results from GitHub ----

async function apply(config: CodeBotConfig, change: Change, result: Result) {
  switch (result.kind) {
    case "built":
      return built(config, change, result);
    case "trial":
      return trialDone(config, change, result);
    case "stage":
      return staged(config, change, result.live);
    case "unstage":
      return left(config, change);
  }
  const { action, step, log } = result;
  if (action === "build") return buildFailed(config, change, step, log);
  if (action === "stage") return stageFailed(config, change, step);
  if (action === "unstage") return leaveFailed(config, change, step);
  if (change.status !== "trial") return;
  await offTrial(config, change);
  await tell(config, change.userId, say.deployFailed(change.title), buttons(change, "try", "fix", "no"));
}

export async function syncIssue(config: CodeBotConfig, issue: number) {
  const known = await store.changeByIssue(issue);
  if (!known) return;
  for (const { id, result } of await newResults(config.githubToken, issue, known.lastComment)) {
    if (!(await store.claimComment(known.id, id))) continue;
    const change = await store.changeByIssue(issue);
    if (change) await apply(config, change, result);
  }
}

/** Ends holds whose time is over, and picks up results that did not arrive. */
export async function tick(config: CodeBotConfig, now = Date.now()) {
  for (const change of await store.changesIn(["building", "staging_start", "staging_end"])) {
    if (!change.issue) continue;
    await syncIssue(config, change.issue);
    if (now - change.updatedAt.getTime() < STALE_MS) continue;
    const late = await store.changeById(change.id);
    if (!late || late.status !== change.status) continue;
    if (late.status === "building") await buildFailed(config, { ...late, tries: 1 }, "other", "");
    else if (late.status === "staging_start") await stageFailed(config, late, "other");
    else await leaveFailed(config, { ...late, tries: 2 }, "other");
  }
  const held = await store.holder();
  if (held?.status === "staging" && held.stageUntil && held.stageUntil.getTime() <= now) {
    const text = await leave(config, held, say.timeUp(held.title));
    if (text) await tell(config, held.userId, text);
  }
  if (!held) await next(config);
}
