import assert from "node:assert/strict";
import { test } from "node:test";
import { openSession, sealSession, SESSION_SECONDS } from "../src/domain/session-cookie";

const now = Date.UTC(2026, 11, 29, 8);
const claims = { email: "Rotem@PlaySmart.local", version: 3 };

test("a session opens until its expiry and never after it", () => {
  const cookie = sealSession("secret", claims, now);
  const open = { email: "rotem@playsmart.local", version: 3 };
  assert.deepEqual(openSession("secret", cookie, now), open);
  assert.deepEqual(openSession("secret", cookie, now + SESSION_SECONDS * 1000 - 1000), open);
  assert.equal(openSession("secret", cookie, now + SESSION_SECONDS * 1000), null);
});

test("a changed, foreign or old-format cookie is refused", () => {
  const [prefix, payload, signature] = sealSession("secret", claims, now).split(".");
  const longer = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  longer.exp += 1_000_000;
  const forged = Buffer.from(JSON.stringify(longer)).toString("base64url");
  assert.equal(openSession("secret", `${prefix}.${forged}.${signature}`, now), null);
  assert.equal(openSession("other", `${prefix}.${payload}.${signature}`, now), null);
  for (const bad of [undefined, "", "v2..", `v1.${payload}.${signature}`]) {
    assert.equal(openSession("secret", bad, now), null);
  }
});
