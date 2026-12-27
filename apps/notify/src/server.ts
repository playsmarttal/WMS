import { createServer } from "node:http";
import postgres from "postgres";
import { requireServiceToken } from "@playsmart/contract";
import {
  channelMode,
  deliverChannel,
  NOTIFY_CHANNELS,
  withNotifyRetry,
  type NotifyChannel,
  type NotifyPayload,
} from "./deliver.ts";

const port = Number(process.env.PORT ?? 3010);

function db() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  return postgres(url, { max: 4, prepare: false });
}

const sql = db();

type OutboundRow = {
  id: string;
  kind: string;
  channel: string;
  sender: string;
  recipients: string;
  subject: string;
  body: string;
};

function recipientsOf(value: string): string[] {
  return value
    .split(/[,;\n]/)
    .map((item) => item.trim())
    .filter(Boolean);
}

async function writeDeadLetter(kind: string, payload: string, error: string) {
  const [existing] = await sql<{ id: string; attempts: number }[]>`
    select id, attempts from dead_letters
    where kind = ${kind} and payload = ${payload} and status = 'open'
    limit 1
  `;
  if (existing) {
    await sql`update dead_letters set error = ${error}, attempts = ${existing.attempts + 1} where id = ${existing.id}`;
    return;
  }
  await sql`insert into dead_letters (kind, payload, error, attempts) values (${kind}, ${payload}, ${error}, 3)`;
}

async function deliverRow(row: OutboundRow, env: NodeJS.ProcessEnv) {
  const channel = row.channel as NotifyChannel;
  const payload: NotifyPayload = {
    kind: row.kind,
    channel,
    recipients: recipientsOf(row.recipients),
    subject: row.subject,
    body: row.body,
    sender: row.sender,
  };
  try {
    const delivered = await withNotifyRetry(() => deliverChannel(payload, env));
    const status = delivered.value.mode === "live" ? "sent" : "simulated";
    const error =
      delivered.value.providerId === "unverified-sender"
        ? "כתובת השולח אינה על דומיין מאומת. ההודעה נרשמה כהדמיה."
        : null;
    await sql`
      update outbound_messages
      set status = ${status}, attempts = ${delivered.attempts}, error = ${error}
      where id = ${row.id}
    `;
    return { status, error };
  } catch (error) {
    const message = error instanceof Error ? error.message : "notify failed";
    await sql`
      update outbound_messages
      set status = 'failed', attempts = 3, error = ${message}
      where id = ${row.id}
    `;
    await writeDeadLetter(
      `notify:${channel}`,
      JSON.stringify({
        kind: row.kind,
        channel,
        recipients: payload.recipients,
        subject: row.subject,
        body: row.body,
      }),
      message,
    );
    return { status: "failed", error: message };
  }
}

async function claimQueued(): Promise<OutboundRow | null> {
  const rows = await sql<OutboundRow[]>`
    update outbound_messages
    set status = 'sending'
    where id = (
      select id from outbound_messages
      where status = 'queued' and channel in ('email', 'telegram', 'whatsapp')
      order by created_at
      for update skip locked
      limit 1
    )
    returning id, kind, channel, sender, recipients, subject, body
  `;
  return rows[0] ?? null;
}

export async function drainNotices(fail?: string) {
  const env = { ...process.env, ...(fail ? { NOTIFY_FAIL: fail } : {}) };
  let processed = 0;
  while (true) {
    const row = await claimQueued();
    if (!row) break;
    await deliverRow(row, env);
    processed += 1;
  }
  return processed;
}

async function replay(payload: NotifyPayload) {
  const [row] = await sql<OutboundRow[]>`
    insert into outbound_messages (kind, channel, sender, recipients, subject, body, status, attempts)
    values (
      ${payload.kind},
      ${payload.channel},
      ${payload.sender || process.env.EMAIL_SENDER || "warehouse@playsmart.local"},
      ${payload.recipients.join(", ")},
      ${payload.subject},
      ${payload.body},
      'sending',
      1
    )
    returning id, kind, channel, sender, recipients, subject, body
  `;
  return deliverRow(row, process.env);
}

function readBody(req: import("node:http").IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk) => chunks.push(chunk as Buffer));
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function send(res: import("node:http").ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", `http://127.0.0.1:${port}`);
    if (req.method === "GET" && url.pathname === "/health") {
      send(res, 200, { ok: true, service: "playsmart-notify" });
      return;
    }
    requireServiceToken({ headers: { get: (name) => req.headers[name] as string | undefined ?? null } });
    if (req.method === "GET" && url.pathname === "/status") {
      send(res, 200, {
        channels: NOTIFY_CHANNELS.map((channel) => ({ channel, mode: channelMode(channel) })),
      });
      return;
    }
    if (req.method === "POST" && url.pathname === "/drain") {
      const raw = await readBody(req);
      const body = raw ? (JSON.parse(raw) as { fail?: string }) : {};
      const allowFail = process.env.ALLOW_TEST_OVERRIDES === "1";
      send(res, 200, { processed: await drainNotices(allowFail ? body.fail : undefined) });
      return;
    }
    if (req.method === "POST" && url.pathname === "/replay") {
      const payload = JSON.parse(await readBody(req)) as NotifyPayload;
      send(res, 200, await replay(payload));
      return;
    }
    send(res, 404, { error: "not found" });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    send(res, message.includes("service token") ? 401 : 500, { error: message });
  }
});

server.listen(port, "0.0.0.0", () => {
  console.log(`playsmart-notify listening on ${port}`);
});

setInterval(() => {
  drainNotices().catch((error) => console.error(error));
}, 500);
