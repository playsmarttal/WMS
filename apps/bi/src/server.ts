import { createServer } from "node:http";
import postgres from "postgres";
import { requireServiceToken } from "@playsmart/contract";

const port = Number(process.env.PORT ?? 3015);

function db() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set");
  return postgres(url, { max: 2, prepare: false });
}

const sql = db();

async function metrics() {
  const ordersByStatus = await sql<{ status: string; count: number }[]>`
    select status, count(*)::int as count from orders group by status order by status
  `;
  const [stock] = await sql<{ on_hand: number }[]>`
    select coalesce(sum(
      case when to_location_id is not null then quantity else 0 end
      - case when from_location_id is not null then quantity else 0 end
    ), 0)::int as on_hand
    from inventory_transactions
  `;
  const notices = await sql<{ status: string; count: number }[]>`
    select status, count(*)::int as count from outbound_messages group by status order by status
  `;
  return {
    ordersByStatus,
    onHand: stock?.on_hand ?? 0,
    notices,
  };
}

function send(res: import("node:http").ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", `http://127.0.0.1:${port}`);
    if (req.method === "GET" && url.pathname === "/health") {
      send(res, 200, { ok: true, service: "playsmart-bi" });
      return;
    }
    requireServiceToken({ headers: { get: (name) => (req.headers[name] as string | undefined) ?? null } });
    if (req.method === "GET" && url.pathname === "/metrics") {
      send(res, 200, await metrics());
      return;
    }
    send(res, 404, { error: "not found" });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    send(res, message.includes("service token") ? 401 : 500, { error: message });
  }
});

server.listen(port, "0.0.0.0", () => {
  console.log(`playsmart-bi listening on ${port}`);
});
