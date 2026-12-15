/**
 * Fast unit tests (no DB). Run: npm run test:unit
 */
import assert from "node:assert/strict";
import { escapeHtml, allowHeaderAuth } from "../src/lib/security";
import {
  parseBody,
  pickScanSchema,
  orderCreateSchema,
  sessionSwitchSchema,
} from "../src/lib/validators";
import { requireRole, type SessionUser } from "../src/domain/session";
import {
  CATALOG_TTL_MS,
  isCatalogStale,
} from "../src/lib/catalog-cache";
import { isNetworkError } from "../src/lib/scan-outbox";

let passed = 0;
let failed = 0;

function test(name: string, fn: () => void) {
  try {
    fn();
    passed += 1;
    console.log(`OK  ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL ${name}`);
    console.error(err);
  }
}

test("escapeHtml escapes XSS payloads", () => {
  assert.equal(
    escapeHtml(`<script>alert("x")</script>`),
    "&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;",
  );
  assert.equal(escapeHtml("A & B"), "A &amp; B");
});

test("allowHeaderAuth respects env", () => {
  const prev = process.env.WMS_ALLOW_HEADER_AUTH;
  delete process.env.WMS_ALLOW_HEADER_AUTH;
  const prevNode = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  assert.equal(allowHeaderAuth(), false);
  process.env.WMS_ALLOW_HEADER_AUTH = "1";
  assert.equal(allowHeaderAuth(), true);
  process.env.WMS_ALLOW_HEADER_AUTH = prev;
  process.env.NODE_ENV = prevNode;
});

test("parseBody rejects invalid pick scan", () => {
  assert.throws(() =>
    parseBody(pickScanSchema, {
      pickTaskLineId: "not-a-uuid",
      barcode: "",
      clientScanId: "x",
    }),
  );
});

test("parseBody accepts valid pick scan", () => {
  const body = parseBody(pickScanSchema, {
    pickTaskLineId: "550e8400-e29b-41d4-a716-446655440000",
    barcode: "7290001001001",
    clientScanId: "pick-scan-abcdef",
  });
  assert.equal(body.barcode, "7290001001001");
});

test("orderCreateSchema requires lines and phone", () => {
  assert.throws(() =>
    parseBody(orderCreateSchema, {
      type: "standard",
      priceTier: "consumer",
      recipientName: "x",
      recipientPhone: "1",
      shipStreet: "a",
      shipCity: "b",
      lines: [],
    }),
  );
});

test("sessionSwitchSchema requires email", () => {
  assert.throws(() => parseBody(sessionSwitchSchema, { email: "not-email" }));
  const ok = parseBody(sessionSwitchSchema, { email: "or@playsmart.local" });
  assert.equal(ok.email, "or@playsmart.local");
});

test("requireRole allows matching role", () => {
  const user: SessionUser = {
    id: "1",
    name: "x",
    email: "x@y.z",
    roles: ["sales"],
  };
  requireRole(user, ["sales", "ops"]);
});

test("requireRole rejects missing role", () => {
  const user: SessionUser = {
    id: "1",
    name: "x",
    email: "x@y.z",
    roles: ["sales"],
  };
  assert.throws(() => requireRole(user, ["picker"]));
});

test("isCatalogStale respects TTL", () => {
  const now = 1_000_000;
  assert.equal(isCatalogStale(undefined, now), true);
  assert.equal(isCatalogStale(now - 1_000, now), false);
  assert.equal(isCatalogStale(now - CATALOG_TTL_MS - 1, now), true);
});

test("isNetworkError detects fetch failures", () => {
  assert.equal(isNetworkError(new TypeError("Failed to fetch")), true);
  assert.equal(isNetworkError(new Error("NetworkError when attempting")), true);
  assert.equal(isNetworkError(new Error("Scan failed")), false);
  assert.equal(isNetworkError("x"), false);
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
