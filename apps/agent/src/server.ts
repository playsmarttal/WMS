import { createServer } from "node:http";
import { mcpBaseUrl, requireServiceToken, serviceJson } from "@playsmart/contract";

const port = Number(process.env.PORT ?? 3014);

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

function toolForTask(task: string): string {
  const text = task.toLowerCase();
  if (text.includes("order") || text.includes("הזמנ")) return "list_orders";
  if (text.includes("catalog") || text.includes("קטלוג")) return "list_catalog";
  return "list_stock";
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", `http://127.0.0.1:${port}`);
    if (req.method === "GET" && url.pathname === "/health") {
      send(res, 200, { ok: true, service: "playsmart-agent" });
      return;
    }
    requireServiceToken({ headers: { get: (name) => (req.headers[name] as string | undefined) ?? null } });
    if (req.method === "POST" && url.pathname === "/run") {
      const body = JSON.parse(await readBody(req)) as { task?: string };
      const tool = toolForTask(body.task ?? "stock");
      const called = await serviceJson<{ result: unknown }>(`${mcpBaseUrl()}/tools/call`, {
        method: "POST",
        body: JSON.stringify({ name: tool }),
      });
      send(res, 200, { runtime: "playsmart-agent", tool, result: called.result });
      return;
    }
    send(res, 404, { error: "not found" });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    send(res, message.includes("service token") ? 401 : 500, { error: message });
  }
});

server.listen(port, "0.0.0.0", () => {
  console.log(`playsmart-agent listening on ${port}`);
});
