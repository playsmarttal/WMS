import assert from "node:assert/strict";
import { test } from "node:test";
import type Anthropic from "@anthropic-ai/sdk";
import { answer, type Model } from "../src/modules/agent/answer";
import { agentConfig, isFromTelegram, webhookSecret } from "../src/modules/agent/config";
import { splitText } from "../src/modules/agent/telegram";
import { matches, runTool, toolsFor } from "../src/modules/agent/tools";

const env = (values: Record<string, string>) => values as unknown as NodeJS.ProcessEnv;
const message = (stop_reason: string, content: unknown[]) => ({ stop_reason, content }) as unknown as Anthropic.Message;
const say = (text: string) => message("end_turn", [{ type: "text", text }]);

test("the agent is off until both secrets are set, and trusts only Telegram", () => {
  assert.equal(agentConfig(env({ CLAUDE_BOT_TOKEN: "1:a" })), null);
  assert.equal(agentConfig(env({ ANTHROPIC_API_KEY: "k" })), null);
  assert.ok(agentConfig(env({ CLAUDE_BOT_TOKEN: "1:a", ANTHROPIC_API_KEY: "k" })));
  assert.equal(isFromTelegram(webhookSecret("1:a"), "1:a"), true);
  for (const wrong of [null, "", "x", webhookSecret("2:b")]) assert.equal(isFromTelegram(wrong, "1:a"), false);
});

test("each role gets only what its screens show", () => {
  const names = (roles: string[]) => toolsFor(roles).map((tool) => tool.name);
  assert.deepEqual(names(["picker"]), []);
  assert.deepEqual(names(["sales"]), ["orders_overview", "find_order"]);
  assert.deepEqual(names(["purchasing"]), ["find_stock", "forecast"]);
  assert.deepEqual(names(["marketing"]), ["find_stock", "sales_report"]);
  assert.equal(names(["admin"]).length, 5);
});

test("a tool outside the role, or with bad input, is refused before it reads anything", async () => {
  assert.equal((await runTool(["picker"], "find_order", { order: "1" })).failed, true);
  assert.equal((await runTool(["admin"], "delete_order", {})).failed, true);
  assert.equal((await runTool(["admin"], "sales_report", { from: "2026-02-31", to: "x" })).failed, true);
});

test("a refused tool goes back to the model, and the loop always ends", async () => {
  const seen: Anthropic.MessageCreateParamsNonStreaming[] = [];
  const model: Model = async (params) => {
    seen.push(structuredClone(params));
    return params.tool_choice?.type === "none"
      ? say("סיום")
      : message("tool_use", [{ type: "tool_use", id: `t${seen.length}`, name: "find_stock", input: {} }]);
  };
  const reply = await answer(model, ["sales"], "2027-01-01", [{ role: "user", content: "כמה יש?" }]);
  assert.equal(reply.text, "סיום");
  assert.equal(seen.length, 7);
  const result = (seen[1].messages.at(-1)!.content as Anthropic.ToolResultBlockParam[])[0];
  assert.equal(result.is_error, true);
});

test("a role without tools still gets an answer, and a refusal is not passed on", async () => {
  const reply = await answer(async (params) => {
    assert.equal(params.tools, undefined);
    return say("אין לי גישה לזה");
  }, ["picker"], "2027-01-01", [{ role: "user", content: "מלאי?" }]);
  assert.equal(reply.text, "אין לי גישה לזה");
  assert.equal((await answer(async () => message("refusal", []), [], "2027-01-01", [])).text, null);
});

test("search words match in any order, and long answers are cut between lines", () => {
  assert.equal(matches("אדומה בובה", ["בובה גדולה אדומה", null]), true);
  assert.equal(matches("כחולה", ["בובה אדומה"]), false);
  assert.equal(matches(undefined, ["x"]), true);
  assert.deepEqual(splitText("aaaa\nbbbb", 6), ["aaaa", "bbbb"]);
  assert.deepEqual(splitText("abcdefgh", 3), ["abc", "def", "gh"]);
  assert.deepEqual(splitText("  "), []);
});
