/**
 * Checks that the extracted services answer on their own processes.
 */
import { config } from "dotenv";
config({ path: ".env.local" });

async function json(url: string, init?: RequestInit) {
  const response = await fetch(url, init);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(`${url} ${response.status} ${JSON.stringify(data)}`);
  return data;
}

async function main() {
  const warehouse = process.env.WAREHOUSE_URL ?? "http://127.0.0.1:3000";
  const shop = process.env.SHOP_URL ?? "http://127.0.0.1:3001";
  const token = process.env.SERVICE_TOKEN?.trim();
  const headers = token ? { "x-service-token": token, "content-type": "application/json" } : { "content-type": "application/json" };

  const catalog = await json(`${warehouse}/api/warehouse/catalog`);
  if (!Array.isArray(catalog.products) || catalog.products.length === 0) {
    throw new Error("warehouse catalog empty");
  }

  const shopHealth = await json(`${shop}/api/health`);
  if (shopHealth.service !== "playsmart-shop") throw new Error("shop health mismatch");
  const shopCatalog = await json(`${shop}/api/shop/catalog`);
  if (!shopCatalog.products?.length) throw new Error("shop catalog empty");

  const notify = await json("http://127.0.0.1:3010/health");
  const channels = await json("http://127.0.0.1:3011/health");
  const shipping = await json("http://127.0.0.1:3012/health");
  const mcp = await json("http://127.0.0.1:3013/health");
  const agent = await json("http://127.0.0.1:3014/health");
  const bi = await json("http://127.0.0.1:3015/health");
  for (const row of [notify, channels, shipping, mcp, agent, bi]) {
    if (!row.ok) throw new Error("sidecar health failed");
  }

  const stock = await json("http://127.0.0.1:3013/tools/call", {
    method: "POST",
    headers,
    body: JSON.stringify({ name: "list_stock" }),
  });
  if (!stock.result?.stock?.length) throw new Error("mcp stock empty");

  const ran = await json("http://127.0.0.1:3014/run", {
    method: "POST",
    headers,
    body: JSON.stringify({ task: "stock" }),
  });
  if (ran.tool !== "list_stock") throw new Error("agent did not call mcp");

  const metrics = await json("http://127.0.0.1:3015/metrics", { headers });
  if (typeof metrics.onHand !== "number") throw new Error("bi metrics missing");

  const label = await json("http://127.0.0.1:3012/labels", {
    method: "POST",
    headers,
    body: JSON.stringify({ packTaskId: "split-label-check" }),
  });
  if (!String(label.tracking).startsWith("PS-SIM-")) throw new Error("shipping label missing");

  console.log("OK  extracted services answer independently");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
