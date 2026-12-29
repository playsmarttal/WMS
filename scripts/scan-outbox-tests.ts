import "fake-indexeddb/auto";
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  discardScan,
  enqueueScan,
  flushScanOutbox,
  listPendingScans,
  removeScan,
  retryRefusedScans,
} from "../src/lib/scan-outbox";

type Reply = { status: number; error?: string } | "offline";

/** Queue scans, answer each request in turn, and report what was sent and what is left. */
async function withScans(
  owners: Array<string | undefined>,
  replies: Reply[],
  run: (sent: string[]) => Promise<void>,
) {
  for (const row of await listPendingScans()) await removeScan(row.id);
  for (const [index, userId] of owners.entries()) {
    await enqueueScan({
      id: `scan-${index + 1}`,
      url: "/api/pick/scan",
      body: { barcode: `b${index + 1}` },
      createdAt: index + 1,
      userId,
    });
  }
  const sent: string[] = [];
  const original = globalThis.fetch;
  globalThis.fetch = (async (_url: string, init: { body: string }) => {
    sent.push((JSON.parse(init.body) as { barcode: string }).barcode);
    const reply = replies.shift() ?? { status: 200 };
    if (reply === "offline") throw new TypeError("Failed to fetch");
    return new Response(JSON.stringify({ error: reply.error }), { status: reply.status });
  }) as unknown as typeof fetch;
  try {
    await run(sent);
  } finally {
    globalThis.fetch = original;
  }
}

test("saved scans survive a signed-out, forbidden, busy or failing server", async () => {
  for (const status of [401, 403, 408, 425, 429, 500, 503]) {
    await withScans(["rotem", "rotem"], [{ status }], async (sent) => {
      const result = await flushScanOutbox("rotem");
      assert.deepEqual(sent, ["b1"], `${status} must stop the queue so the order is kept`);
      assert.equal(result.remaining, 2, `${status} must not delete scans`);
      assert.equal(result.blocked, status === 401 ? "signed_out" : status === 403 ? "forbidden" : "server");
      const later = await flushScanOutbox("rotem");
      assert.deepEqual(sent, ["b1", "b1", "b2"]);
      assert.deepEqual([later.sent, later.remaining], [2, 0]);
    });
  }
});

test("a lost connection stops the queue and keeps every scan in order", async () => {
  await withScans(["rotem", "rotem"], ["offline"], async (sent) => {
    const result = await flushScanOutbox("rotem");
    assert.deepEqual(sent, ["b1"]);
    assert.deepEqual([result.blocked, result.remaining], ["offline", 2]);
  });
});

test("a refused scan is kept for the worker to see, retry or remove", async () => {
  await withScans(["rotem", "rotem"], [{ status: 400, error: "wrong shelf" }], async (sent) => {
    const result = await flushScanOutbox("rotem");
    assert.deepEqual([result.sent, result.refused, result.remaining], [1, 1, 0]);
    const [row] = await listPendingScans();
    assert.equal(row.refused, "wrong shelf");
    await flushScanOutbox("rotem");
    assert.deepEqual(sent, ["b1", "b2"], "a refused scan is not resent by itself");
    await retryRefusedScans("rotem");
    await flushScanOutbox("rotem");
    assert.deepEqual(sent, ["b1", "b2", "b1"]);
    assert.equal((await listPendingScans()).length, 0);
  });
  await withScans(["rotem"], [{ status: 409, error: "closed" }], async () => {
    await flushScanOutbox("rotem");
    await discardScan("scan-1");
    assert.equal((await listPendingScans()).length, 0);
  });
});

test("scans are only sent as the worker who made them", async () => {
  await withScans(["rotem", "dana", "rotem"], [], async (sent) => {
    assert.equal((await flushScanOutbox(null)).blocked, "signed_out");
    assert.deepEqual(sent, []);
    const result = await flushScanOutbox("rotem");
    assert.deepEqual(sent, ["b1", "b3"]);
    assert.equal(result.remaining, 0);
    assert.deepEqual((await listPendingScans()).map((row) => row.userId), ["dana"]);
  });
});

test("two flushes at once send each scan once", async () => {
  await withScans(["rotem", "rotem"], [], async (sent) => {
    await Promise.all([flushScanOutbox("rotem"), flushScanOutbox("rotem")]);
    assert.deepEqual(sent, ["b1", "b2"]);
  });
});
