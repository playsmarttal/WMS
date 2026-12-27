import { createServer } from "node:http";
import {
  requireServiceToken,
  serviceJson,
  warehouseBaseUrl,
} from "@playsmart/contract";

const port = Number(process.env.PORT ?? 3013);

const tools = [
  { name: "list_stock", description: "Read warehouse on-hand and available stock" },
  { name: "list_catalog", description: "Read the warehouse catalog and availability" },
  { name: "list_orders", description: "Read recent warehouse orders" },
];

async function callTool(name: string) {
  if (name === "list_stock") {
    return serviceJson(`${warehouseBaseUrl()}/api/warehouse/stock`);
  }
  if (name === "list_catalog") {
    return serviceJson(`${warehouseBaseUrl()}/api/warehouse/catalog`);
  }
  if (name === "list_orders") {
    return serviceJson(`${warehouseBaseUrl()}/api/warehouse/orders`);
  }
  throw new Error(`Unknown tool ${name}`);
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
      send(res, 200, { ok: true, service: "playsmart-mcp" });
      return;
    }
    requireServiceToken({ headers: { get: (name) => (req.headers[name] as string | undefined) ?? null } });
    if (req.method === "GET" && url.pathname === "/tools") {
      send(res, 200, { tools });
      return;
    }
    if (req.method === "POST" && url.pathname === "/tools/call") {
      const body = JSON.parse(await readBody(req)) as { name?: string };
      if (!body.name) {
        send(res, 400, { error: "name required" });
        return;
      }
      send(res, 200, { result: await callTool(body.name) });
      return;
    }
    send(res, 404, { error: "not found" });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    send(res, message.includes("service token") ? 401 : 500, { error: message });
  }
});

server.listen(port, "0.0.0.0", () => {
  console.log(`playsmart-mcp listening on ${port}`);
});
