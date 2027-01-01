import assert from "node:assert/strict";
import { test } from "node:test";
import { onboardingText } from "../src/lib/onboarding-text";
import { viewAsValue, viewedUser } from "../src/domain/view-as";
import { openSession, sealSession, SESSION_SECONDS, sessionSeconds } from "../src/domain/session-cookie";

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

test("an admin can look through one role, and nobody gains rights from it", () => {
  const admin = { id: "1", roles: ["admin", "sales"] };
  const cookie = viewAsValue("session-a", "picker");
  assert.deepEqual(viewedUser(admin, "session-a", cookie), { id: "1", roles: ["picker"], viewingAs: "picker" });
  // Another sign-in, an edited role, and someone who is not an admin.
  assert.equal(viewedUser(admin, "session-b", cookie), admin);
  assert.equal(viewedUser(admin, "session-a", cookie.replace("picker", "admin")), admin);
  const picker = { id: "2", roles: ["picker"] };
  assert.equal(viewedUser(picker, "session-a", viewAsValue("session-a", "marketing")), picker);
});

test("the chosen time limits new sign-ins, and a shorter one also ends older ones", () => {
  assert.equal(sessionSeconds("1"), 3600);
  for (const bad of [undefined, "", "0", "-1", "999", "1h"]) assert.equal(sessionSeconds(bad), SESSION_SECONDS);
  const long = sealSession("secret", claims, now, sessionSeconds("24"));
  const later = now + 2 * 3600 * 1000;
  assert.ok(openSession("secret", long, later, sessionSeconds("24")));
  assert.equal(openSession("secret", long, later, sessionSeconds("1")), null);
  // A longer time chosen later does not stretch a sign-in that was made for less.
  const short = sealSession("secret", claims, now, sessionSeconds("1"));
  assert.equal(openSession("secret", short, later, sessionSeconds("24")), null);
});

test("the join instructions hold only the steps that apply", () => {
  const base = { name: "דנה", email: "d@x.co", address: "https://wms/login", password: null, telegram: null };
  const simple = onboardingText(base);
  assert.ok(simple.includes("https://wms/login") && !simple.includes("Start") && !simple.includes("1."));
  const full = onboardingText({ ...base, password: { link: "P", hours: 72 }, telegram: { link: "T", days: 7 } });
  assert.ok(full.includes("3. ") && full.includes("72") && full.includes("Start"));
});
