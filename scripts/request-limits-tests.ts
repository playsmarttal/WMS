import assert from "node:assert/strict";
import { test } from "node:test";
import { isForeignChange } from "../src/lib/foreign-origin";
import { clientAddress, createRateLimiter } from "../src/lib/rate-limit";

test("the limit is per address and slides, with no fresh burst at the minute mark", () => {
  const check = createRateLimiter({ limit: 10, windowMs: 60_000 });
  for (let i = 0; i < 10; i += 1) assert.equal(check("a", 59_000).ok, true);
  const refused = check("a", 59_000);
  assert.ok(!refused.ok && refused.retryAfter === 60);
  assert.equal(check("b", 59_000).ok, true);
  assert.equal(check("a", 59_000 + 60_000).ok, false);
  let allowed = 0;
  for (let i = 0; i < 10; i += 1) if (check("a", 59_000 + 90_000).ok) allowed += 1;
  assert.equal(allowed, 5);
  assert.equal(check("a", 59_000 + 300_000).ok, true);
});

test("a caller cannot pick its own address through x-forwarded-for", () => {
  assert.equal(clientAddress(new Headers({ "cf-connecting-ip": "1.1.1.1", "x-forwarded-for": "9.9.9.9" })), "1.1.1.1");
  assert.equal(clientAddress(new Headers({ "x-forwarded-for": "9.9.9.9, 2.2.2.2" })), "2.2.2.2");
});

test("changes from another site are refused, while the app, services and Postman pass", () => {
  const request = (method: string, headers: Record<string, string>) => ({ method, headers: new Headers(headers) });
  const host = "playsmart-wms.onrender.com";
  assert.equal(isForeignChange(request("POST", { host, origin: "https://evil.example" })), true);
  assert.equal(isForeignChange(request("DELETE", { host, origin: "null" })), true);
  assert.equal(isForeignChange(request("POST", { host, origin: `https://${host}` })), false);
  assert.equal(isForeignChange(request("POST", { host: "10.0.0.1:10000", "x-forwarded-host": host, origin: `https://${host}` })), false);
  assert.equal(isForeignChange(request("POST", { host })), false);
  assert.equal(isForeignChange(request("GET", { host, origin: "https://evil.example" })), false);
});
