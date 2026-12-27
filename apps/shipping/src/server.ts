import { createServer } from "node:http";
import postgres from "postgres";
import { requireServiceToken } from "@playsmart/contract";
import { issueSimulatedLabel } from "./label.ts";

const port = Number(process.env.PORT ?? 3012);

function db() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  return postgres(url, { max: 4, prepare: false });
}

const sql = db();

async function writeCourierFailure(packTaskId: string, error: string) {
  await sql`
    insert into dead_letters (kind, payload, error, attempts)
    values ('courier', ${packTaskId}, ${error}, 1)
  `;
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
      send(res, 200, { ok: true, service: "playsmart-shipping" });
      return;
    }
    requireServiceToken({ headers: { get: (name) => (req.headers[name] as string | undefined) ?? null } });
    if (req.method === "POST" && url.pathname === "/labels") {
      const body = JSON.parse(await readBody(req)) as { packTaskId?: string; fail?: boolean };
      if (!body.packTaskId) {
        send(res, 400, { error: "packTaskId required" });
        return;
      }
      try {
        send(res, 200, issueSimulatedLabel(body.packTaskId, { fail: body.fail }));
      } catch (error) {
        const message = error instanceof Error ? error.message : "courier failed";
        await writeCourierFailure(body.packTaskId, message);
        send(res, 502, { error: message });
      }
      return;
    }
    send(res, 404, { error: "not found" });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    send(res, message.includes("service token") ? 401 : 500, { error: message });
  }
});

server.listen(port, "0.0.0.0", () => {
  console.log(`playsmart-shipping listening on ${port}`);
});
