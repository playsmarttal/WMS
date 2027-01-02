// Tells the bot how a step ended: a comment on the task, then a nudge to read it.
// Usage: node report.mjs '<JSON>'   (environment: GH_TOKEN, REPO, ISSUE, BOT_URL)
const { GH_TOKEN, REPO, ISSUE, BOT_URL } = process.env;
const body = `<!-- code-bot -->\n\`\`\`json\n${JSON.stringify(JSON.parse(process.argv[2])).replaceAll("```", "'''")}\n\`\`\``;

const response = await fetch(`https://api.github.com/repos/${REPO}/issues/${ISSUE}/comments`, {
  method: "POST",
  headers: { authorization: `Bearer ${GH_TOKEN}`, accept: "application/vnd.github+json" },
  body: JSON.stringify({ body }),
});
if (!response.ok) throw new Error(`comment failed: ${response.status}`);

// The service may be asleep, which takes about a minute.
for (let attempt = 0; attempt < 5; attempt += 1) {
  const nudge = await fetch(`${BOT_URL}/api/agent/code`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ issue: Number(ISSUE) }),
    signal: AbortSignal.timeout(120_000),
  }).catch(() => null);
  if (nudge?.ok) process.exit(0);
  await new Promise((resolve) => setTimeout(resolve, 15_000));
}
console.error("the bot did not answer; it will read the comment next time it is used");
