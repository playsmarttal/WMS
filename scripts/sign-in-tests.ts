import assert from "node:assert/strict";
import { test } from "node:test";
import { checkPassword, hashPassword, passwordProblem } from "../src/domain/password";
import { sealSession, sessionStart } from "../src/domain/session-cookie";
import { trustedOrigin } from "../src/lib/trusted-origin";

const person = { name: "רותם לוי", email: "rotem.levi@playsmart.local", username: "rotem.levi" };

test("a password is stored as a salted hash and checked", async () => {
  const [first, second] = await Promise.all([hashPassword("ארבע מילים בלי קשר"), hashPassword("ארבע מילים בלי קשר")]);
  assert.notEqual(first, second);
  assert.ok(!first.includes("מילים"));
  assert.equal(await checkPassword("ארבע מילים בלי קשר", first), true);
  assert.equal(await checkPassword("ארבע מילים בלי קשר ", first), false);
  assert.equal(await checkPassword("anything", "not-a-hash"), false);
});

test("short, repeated, common and personal passwords are refused", () => {
  for (const bad of ["short", "aaaaaaaaaaaaaa", "password1234", "rotem.levi2026", "x".repeat(129)]) {
    assert.ok(passwordProblem(bad, person), bad);
  }
  assert.equal(passwordProblem("correct horse battery staple", person), null);
  assert.equal(passwordProblem("my password is a long phrase", person), null);
});

test("the start of a session is read only from a valid cookie", () => {
  const now = Date.UTC(2026, 11, 30, 8);
  const cookie = sealSession("secret", { email: person.email, version: 1 }, now);
  assert.equal(sessionStart("secret", cookie, now + 1000), now);
  assert.equal(sessionStart("other", cookie, now), null);
  assert.equal(sessionStart("secret", undefined, now), null);
});

test("links use the configured address, not the caller's Host header", () => {
  const before = { app: process.env.APP_ORIGIN, render: process.env.RENDER_EXTERNAL_URL };
  const req = new Request("http://x/", { headers: { host: "evil.example" } });
  delete process.env.APP_ORIGIN;
  process.env.RENDER_EXTERNAL_URL = "https://playsmart-wms-staging.onrender.com";
  assert.equal(trustedOrigin(req), "https://playsmart-wms-staging.onrender.com");
  process.env.APP_ORIGIN = "https://wms.play-smart.co.il/";
  assert.equal(trustedOrigin(req), "https://wms.play-smart.co.il");
  for (const [key, value] of [["APP_ORIGIN", before.app], ["RENDER_EXTERNAL_URL", before.render]] as const) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});
