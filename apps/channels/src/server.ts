import { createServer } from "node:http";
import postgres from "postgres";
import { requireServiceToken } from "@playsmart/contract";
import { adapterFor } from "./adapters.ts";

const port = Number(process.env.PORT ?? 3011);

function db() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  return postgres(url, { max: 4, prepare: false });
}

const sql = db();

type OutboundRow = {
  id: string;
  recipients: string;
  subject: string;
  body: string;
};

async function writeDeadLetter(kind: string, payload: string, error: string) {
  await sql`insert into dead_letters (kind, payload, error, attempts) values (${kind}, ${payload}, ${error}, 1)`;
}

async function claimQueued(): Promise<OutboundRow | null> {
  const rows = await sql<OutboundRow[]>`
    update outbound_messages
    set status = 'sending'
    where id = (
      select id from outbound_messages
      where status = 'queued' and kind = 'channel_update'
      order by created_at
      for update skip locked
      limit 1
    )
    returning id, recipients, subject, body
  `;
  return rows[0] ?? null;
}

export async function drainChannels() {
  let processed = 0;
  while (true) {
    const row = await claimQueued();
    if (!row) break;
    const adapter = adapterFor(row.recipients);
    try {
      const result = await adapter.deliver(row);
      await sql`
        update outbound_messages
        set status = ${result.status}, error = null, attempts = 1
        where id = ${row.id}
      `;
    } catch (error) {
      const message = error instanceof Error ? error.message : "channel update failed";
      await sql`
        update outbound_messages
        set status = 'failed', error = ${message}, attempts = 1
        where id = ${row.id}
      `;
      await writeDeadLetter(`channel:${adapter.name}`, JSON.stringify(row), message);
    }
    processed += 1;
  }
  return processed;
}

function send(res: import("node:http").ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", `http://127.0.0.1:${port}`);
    if (req.method === "GET" && url.pathname === "/health") {
      send(res, 200, { ok: true, service: "playsmart-channels" });
      return;
    }
    requireServiceToken({ headers: { get: (name) => (req.headers[name] as string | undefined) ?? null } });
    if (req.method === "POST" && url.pathname === "/drain") {
      send(res, 200, { processed: await drainChannels() });
      return;
    }
    send(res, 404, { error: "not found" });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    send(res, message.includes("service token") ? 401 : 500, { error: message });
  }
});

server.listen(port, "0.0.0.0", () => {
  console.log(`playsmart-channels listening on ${port}`);
});

setInterval(() => {
  drainChannels().catch((error) => console.error(error));
}, 500);
