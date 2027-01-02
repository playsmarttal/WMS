/**
 * Fast unit tests (no DB). Run: npm run test:unit
 */
import assert from "node:assert/strict";
import { pageNumbers, pageWindow, parsePageSize } from "../src/lib/pagination";
import { readdirSync, readFileSync } from "node:fs";
import { escapeHtml, allowHeaderAuth } from "../src/lib/security";
import { appOrigin } from "../src/lib/app-origin";
import {
  parseBody,
  pickScanSchema,
  orderCreateSchema,
  sessionSwitchSchema,
} from "../src/lib/validators";
import { percentile, winningClaimIds, type Claim } from "../src/domain/claim";
import { canAccess } from "../src/domain/access";
import { requireActor } from "../src/domain/actor";
import { verifiedGoogleEmail } from "../src/lib/google-profile";
import { humanError } from "../src/lib/human-error";
import { groupUserRoles, requireRole, type SessionUser } from "../src/domain/session";
import {
  CATALOG_TTL_MS,
  isCatalogStale,
} from "../src/lib/catalog-cache";
import { isNetworkError } from "../src/lib/scan-outbox";
import { formatWarehouseStamp } from "../src/lib/warehouse-time";
import { auditUserOptions } from "../src/domain/audit-filters";
import { matchesTableFilters } from "../src/domain/table-filters";
import { he } from "../src/i18n/he";
import { matchOpenPickLine, type ScannablePickLine } from "../src/domain/pick";
import { canUndoAudit, reversibleAuditAction } from "../src/domain/audit-privilege";
import { holdKind } from "../src/domain/holds";
import {
  parseCatalogOrder,
  presentCatalogRow,
  policyEntry,
  SETTING_CATALOG,
  settingEntry,
  sortCatalogRows,
} from "../src/domain/settings-catalog";
import { buildThroughputBuckets, isThroughputResolution, throughputStepsFor } from "../src/domain/throughput";
import { historyReasonLabel, ledgerTypeLabel } from "../src/lib/history-labels";
import { nextLineAfter } from "../src/lib/pick-route";
import { resolveTheme } from "../src/lib/theme";
import { STOREFRONT_PRODUCTS } from "../src/db/storefront-catalog";
import {
  freshToastClock,
  pauseToastClock,
  toastWait,
} from "../src/lib/toast-clock";
import {
  enabledNotifyChannels,
  parseRecipientList,
  settingEnabled,
  invalidRecipients,
  isNotificationSetting,
} from "../src/domain/notify";
import { groupFailures } from "../src/lib/failure-text";
import { shopPublicUrl } from "../src/lib/shop-url";
import { buildReport, type ReportInput } from "../src/domain/report";
import { bucketDays, lastDays, periodSchema, previousPeriod } from "../src/lib/period";
import { addDays, buildForecast, holidayOn, seasonDays, type DailySale } from "../src/domain/forecast";
import { sampleSales } from "../src/domain/forecast-sample";
import { forecastQuerySchema, insightsQuerySchema } from "../src/lib/validators";
import { biViewsFor, canOpenBiView } from "../src/domain/bi-views";
import { SAMPLE_COUPONS, sampleOrders } from "../src/domain/insights-sample";
import {
  buildInsights,
  countEmptyDays,
  trendOf,
  type InsightInput,
  type SaleLine,
  type SaleOrder,
} from "../src/domain/sales-insights";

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

test("published Google sign-in uses the public app origin", () => {
  const published = new Request("https://provider.example/api/auth/google", {
    headers: { referer: "https://playsmart-wms.apps.grok.bot/login" },
  });
  assert.equal(appOrigin(published), "https://playsmart-wms.apps.grok.bot");
  const local = new Request("http://127.0.0.1:3000/api/auth/google", {
    headers: { referer: "http://127.0.0.1:3000/login" },
  });
  assert.equal(appOrigin(local), "http://127.0.0.1:3000");
  const render = new Request("https://0.0.0.0:10000/api/auth/google", {
    headers: {
      host: "wms-tiy3.onrender.com",
      "x-forwarded-proto": "https",
    },
  });
  assert.equal(appOrigin(render), "https://wms-tiy3.onrender.com");
  const forwarded = new Request("https://0.0.0.0:10000/api/auth/google", {
    headers: {
      host: "0.0.0.0:10000",
      "x-forwarded-host": "wms-tiy3.onrender.com",
      "x-forwarded-proto": "https",
    },
  });
  assert.equal(appOrigin(forwarded), "https://wms-tiy3.onrender.com");
  const previous = process.env.RENDER_EXTERNAL_URL;
  process.env.RENDER_EXTERNAL_URL = "https://wms-tiy3.onrender.com";
  const internal = new Request("https://0.0.0.0:10000/api/auth/google", {
    headers: { host: "0.0.0.0:10000" },
  });
  assert.equal(appOrigin(internal), "https://wms-tiy3.onrender.com");
  if (previous === undefined) delete process.env.RENDER_EXTERNAL_URL;
  else process.env.RENDER_EXTERNAL_URL = previous;
});

test("allowHeaderAuth respects env", () => {
  const prev = process.env.WMS_ALLOW_HEADER_AUTH;
  delete process.env.WMS_ALLOW_HEADER_AUTH;
  const prevNode = process.env.NODE_ENV;
  process.env.NODE_ENV = "production";
  assert.equal(allowHeaderAuth(), false);
  process.env.WMS_ALLOW_HEADER_AUTH = "1";
  assert.equal(allowHeaderAuth(), false);
  process.env.WMS_ALLOW_HEADER_AUTH = prev;
  process.env.NODE_ENV = prevNode;
});

test("Google sign-in needs an email that Google has verified", () => {
  assert.equal(verifiedGoogleEmail({ email: " Tal@Example.com ", email_verified: true }), "tal@example.com");
  assert.equal(verifiedGoogleEmail({ email: "tal@example.com", email_verified: "true" }), "tal@example.com");
  assert.equal(verifiedGoogleEmail({ email: "tal@example.com", email_verified: false }), null);
  assert.equal(verifiedGoogleEmail({ email: "tal@example.com" }), null);
  assert.equal(verifiedGoogleEmail({ email_verified: true }), null);
  assert.equal(verifiedGoogleEmail(null), null);
});

test("a warehouse action without a signed-in person is refused", () => {
  assert.throws(() => requireActor(""));
  assert.throws(() => requireActor(undefined as unknown as string));
  assert.equal(requireActor("user-1"), "user-1");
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

test("parseBody accepts a pick scan identified by the task", () => {
  const body = parseBody(pickScanSchema, {
    pickTaskId: "550e8400-e29b-41d4-a716-446655440000",
    barcode: "7290001001001",
    clientScanId: "pick-scan-abcdef",
  });
  assert.equal(body.pickTaskId, "550e8400-e29b-41d4-a716-446655440000");
});

test("parseBody rejects a pick scan with no task or line", () => {
  assert.throws(() =>
    parseBody(pickScanSchema, {
      barcode: "7290001001001",
      clientScanId: "pick-scan-abcdef",
    }),
  );
});

const scanLines: ScannablePickLine[] = [
  {
    id: "line-a",
    expectedQty: 2,
    pickedQty: 0,
    status: "pending",
    locationScanned: false,
    sku: "PS-1001",
    barcode: "7290001001001",
    location: "A-01-01",
  },
  {
    id: "line-b",
    expectedQty: 1,
    pickedQty: 0,
    status: "pending",
    locationScanned: false,
    sku: "PS-1003",
    barcode: "7290001001003",
    location: "A-01-01",
  },
];

test("a product scan finds the only open line with that barcode", () => {
  assert.equal(matchOpenPickLine(scanLines, "7290001001003"), "line-b");
  assert.equal(matchOpenPickLine(scanLines, "PS-1001"), "line-a");
});

test("a shelf shared by several lines can be scanned, and scanned again", () => {
  assert.equal(matchOpenPickLine(scanLines, "A-01-01"), "line-a");
  const scanned = scanLines.map((line) => ({ ...line, locationScanned: true }));
  assert.equal(matchOpenPickLine(scanned, "A-01-01"), "line-a");
});

test("the same product twice on one shelf fills the first open line", () => {
  const lines = [
    { ...scanLines[0], location: "A-01-01", locationScanned: true },
    { ...scanLines[0], id: "gift", location: "A-01-01", locationScanned: true },
  ];
  assert.equal(matchOpenPickLine(lines, "PS-1001"), "line-a");
});

test("the pick screen moves on when an item is finished", () => {
  const line = (id: string, location: string, pickedQty: number, status = "pending") => ({
    id,
    location,
    pickedQty,
    expectedQty: 2,
    status,
  });
  const next = (lines: ReturnType<typeof line>[], touched?: string) =>
    nextLineAfter(lines, touched)?.id ?? null;
  assert.equal(next([line("a", "A", 1), line("b", "A", 0)], "a"), "a", "stay until finished");
  assert.equal(next([line("a", "A", 0), line("b", "B", 2), line("c", "B", 0)], "b"), "c", "same shelf first");
  assert.equal(next([line("a", "A", 0), line("b", "B", 2)], "b"), "a", "then the first open item");
  assert.equal(next([line("a", "A", 0, "short"), line("b", "B", 0)], "a"), "b", "skip a shortage");
  assert.equal(next([line("a", "A", 2)], "a"), null, "nothing left");
});

test("a repeated product uses the line whose location was already scanned", () => {
  const lines = [
    { ...scanLines[0], location: "A-01-01", locationScanned: true },
    { ...scanLines[0], id: "line-c", location: "B-02-01", locationScanned: false },
  ];
  assert.equal(matchOpenPickLine(lines, "7290001001001"), "line-a");
});

test("an unknown scan does not match a line", () => {
  assert.throws(() => matchOpenPickLine(scanLines, "nope"), /לא תואם/);
});

test("only the CEO and the developer can undo an audit row", () => {
  assert.equal(canUndoAudit("tal@playsmart.local"), true);
  assert.equal(canUndoAudit("ben@playsmart.local"), true);
  assert.equal(canUndoAudit("ofir@playsmart.local"), false);
  assert.equal(canUndoAudit("rotem@playsmart.local"), false);
  assert.equal(reversibleAuditAction("pick_start"), true);
  assert.equal(reversibleAuditAction("login"), false);
  assert.equal(reversibleAuditAction("audit_undo"), false);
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

test("groupUserRoles folds one join into one person", () => {
  const people = groupUserRoles([
    { id: "1", name: "רותם · מחסן", email: "rotem@playsmart.local", role: "packer" },
    { id: "1", name: "רותם · מחסן", email: "rotem@playsmart.local", role: "picker" },
    { id: "1", name: "רותם · מחסן", email: "rotem@playsmart.local", role: "picker" },
    { id: "2", name: "אור · מכירות", email: "or@playsmart.local", role: null },
  ]);
  assert.equal(people.length, 2);
  assert.deepEqual(people[0].roles, ["packer", "picker"]);
  assert.deepEqual(people[1].roles, []);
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
  assert.throws(
    () => requireRole(user, ["ops", "picker", "packer"]),
    (err: unknown) => {
      assert.ok(err instanceof Error);
      assert.equal(err.message.includes("Role required"), false);
      assert.match(err.message, /מכירות/);
      assert.match(err.message, /ליקוט/);
      return true;
    },
  );
});

test("warehouse roles stay off the price list", () => {
  const roles = ["picker", "packer"];
  assert.equal(canAccess(roles, "orders"), false);
  assert.equal(canAccess(roles, "stock"), false);
  assert.equal(canAccess(roles, "ops"), false);
  assert.equal(canAccess(roles, "audit"), false);
  assert.equal(canAccess(roles, "pick"), true);
  assert.equal(canAccess(roles, "pack"), true);
  assert.equal(canAccess(roles, "handover"), true);
  assert.equal(canAccess(["sales"], "orders"), true);
  assert.equal(canAccess(["sales"], "pick"), false);
  assert.equal(canAccess(["admin"], "orders"), true);
});

test("legacy role errors become Hebrew", () => {
  const text = humanError("Role required: ops|picker|packer (user has sales)");
  assert.equal(text.includes("Role required"), false);
  assert.match(text, /מכירות/);
});

test("isCatalogStale respects TTL", () => {
  const now = 1_000_000;
  assert.equal(isCatalogStale(undefined, now), true);
  assert.equal(isCatalogStale(now - 1_000, now), false);
  assert.equal(isCatalogStale(now - CATALOG_TTL_MS - 1, now), true);
});

test("admin role passes every screen check", () => {
  const user: SessionUser = {
    id: "1",
    name: "בן",
    email: "ben@playsmart.local",
    roles: ["admin"],
  };
  requireRole(user, ["picker"]);
  requireRole(user, ["packer"]);
});


test("same-day claim beats an earlier standard order for the last unit", () => {
  const claims: Claim[] = [
    {
      id: "standard",
      type: "standard",
      createdAt: 1,
      lines: [{ productId: "sku", qty: 1 }],
    },
    {
      id: "same-day",
      type: "same_day",
      createdAt: 2,
      lines: [{ productId: "sku", qty: 1 }],
    },
  ];
  const won = winningClaimIds(new Map([["sku", 1]]), claims);
  assert.equal(won.has("same-day"), true);
  assert.equal(won.has("standard"), false);
});

test("earlier same-day claim wins when both are same-day", () => {
  const claims: Claim[] = [
    {
      id: "later",
      type: "same_day",
      createdAt: 20,
      lines: [{ productId: "sku", qty: 1 }],
    },
    {
      id: "earlier",
      type: "same_day",
      createdAt: 10,
      lines: [{ productId: "sku", qty: 1 }],
    },
  ];
  const won = winningClaimIds(new Map([["sku", 1]]), claims);
  assert.deepEqual([...won], ["earlier"]);
});

test("a claim that needs more than available waits", () => {
  const claims: Claim[] = [
    {
      id: "big",
      type: "same_day",
      createdAt: 1,
      lines: [{ productId: "sku", qty: 3 }],
    },
  ];
  const won = winningClaimIds(new Map([["sku", 2]]), claims);
  assert.equal(won.size, 0);
});

test("percentile uses nearest rank", () => {
  const sample = [10, 20, 30, 40];
  assert.equal(percentile(sample, 50), 20);
  assert.equal(percentile(sample, 95), 40);
  assert.equal(percentile([], 95), null);
});

test("audit stamp is Jerusalem DD/MM/YY and 24-hour HH:MM", () => {
  // 16 Dec 2026 15:14:44 UTC is 17:14 in Asia/Jerusalem (UTC+2 in December).
  const winter = formatWarehouseStamp("2026-12-16T15:14:44.000Z");
  assert.equal(winter.date, "16/12/26");
  assert.equal(winter.time, "17:14");

  const afternoon = formatWarehouseStamp("2026-12-16T10:05:00.000Z");
  assert.equal(afternoon.date, "16/12/26");
  assert.equal(afternoon.time, "12:05");

  const morning = formatWarehouseStamp("2026-12-16T06:07:59.000Z");
  assert.equal(morning.time, "08:07");

  const midnight = formatWarehouseStamp("2026-12-15T22:00:00.000Z");
  assert.equal(midnight.date, "16/12/26");
  assert.equal(midnight.time, "00:00");

  // July is IDT (UTC+3), so the same clock time is three hours ahead of UTC.
  const summer = formatWarehouseStamp("2026-07-16T14:14:00.000Z");
  assert.equal(summer.date, "16/07/26");
  assert.equal(summer.time, "17:14");

  const nextYear = formatWarehouseStamp("2026-12-31T22:30:00.000Z");
  assert.equal(nextYear.date, "01/01/27");
  assert.equal(nextYear.time, "00:30");

  assert.deepEqual(formatWarehouseStamp("not-a-date"), { date: "—", time: "—" });
});

test("audit user options keep people with no events", () => {
  const people = auditUserOptions([
    { id: "2", name: "רותם · מחסן" },
    { id: "1", name: "טל · מנכ״ל" },
    { id: "3", name: "בן · מפתח" },
  ]);
  assert.deepEqual(
    people.map((person) => person.id),
    ["3", "1", "2"],
  );
});

test("parcel entity label is Hebrew", () => {
  assert.equal(he.audit.entities.parcel, "חבילה");
  assert.equal(he.audit.actions["handover.scan"], "מסירה לשליח");
  assert.equal(he.audit.entities.pack_task_line, "שורת אריזה");
});

test("table filters combine search and column filters", () => {
  const searchText = "PS-100 מיכל תל אביב אותו יום";
  assert.equal(matchesTableFilters(searchText, "", []), true);
  assert.equal(matchesTableFilters(searchText, "מיכל", []), true);
  assert.equal(matchesTableFilters(searchText, "חיפה", []), false);
  assert.equal(
    matchesTableFilters(searchText, "מיכל", [{ query: "ps-100", text: "PS-100" }]),
    true,
  );
  assert.equal(
    matchesTableFilters(searchText, "מיכל", [{ query: "חיפה", text: "תל אביב" }]),
    false,
  );
  assert.equal(
    matchesTableFilters(searchText, "", [{ query: "same_day", text: "same_day", exact: true }]),
    true,
  );
  assert.equal(
    matchesTableFilters(searchText, "", [{ query: "standard", text: "same_day", exact: true }]),
    false,
  );
  assert.equal(
    matchesTableFilters(searchText, "  ", [{ query: "   ", text: "PS-100" }]),
    true,
  );
});

test("filter chrome keeps add-filter and drops the custom filter", () => {
  assert.equal(he.filters.add, "הוסף מסנן");
  assert.equal(he.filters.search, "חיפוש");
  assert.equal("customFilter" in he.audit, false);
});

test("an expanded toast keeps its remaining time until collapse", () => {
  const started = freshToastClock(1_000, false);
  const paused = pauseToastClock(started, 2_500);
  assert.equal(paused.deadline, null);
  assert.equal(paused.remaining, 3500);
  assert.equal(toastWait(paused, 9_000), 3500);
  const opened = freshToastClock(9_000, true);
  assert.equal(opened.deadline, null);
  assert.equal(toastWait(opened, 20_000), 5000);
});

test("hold release follows the short pick, the pack exception, or the queue", () => {
  assert.equal(holdKind({ packStatus: "exception", pickStatus: "completed" }), "pack_exception");
  assert.equal(holdKind({ packStatus: null, pickStatus: "completed" }), "short_pick");
  assert.equal(holdKind({ packStatus: "cancelled", pickStatus: "open" }), "queue");
});

test("settings and policies present a name and description instead of the raw key", () => {
  const theme = presentCatalogRow("settings", { key: "theme", value: "dark" });
  assert.equal(theme.name, settingEntry("theme").name);
  assert.equal(theme.displayValue, "כהה");
  const policy = presentCatalogRow("policies", { key: "gift_oos_policy", value: "ship_without" });
  assert.equal(policy.name, policyEntry("gift_oos_policy").name);
  assert.match(policy.description, /מתנה/);
});

test("throughput buckets count completed work in the selected resolution", () => {
  const now = new Date("2026-12-27T12:00:00.000Z");
  const buckets = buildThroughputBuckets(
    ["2026-12-27T11:10:00.000Z", "2026-12-27T11:40:00.000Z", "2026-12-26T12:00:00.000Z"],
    "hours",
    1,
    now,
  );
  assert.equal(buckets.reduce((sum, row) => sum + row.count, 0), 2);
  assert.equal(resolveTheme("system", true), "dark");
  const halfHours = buildThroughputBuckets([], "hours", 0.5, now);
  assert.equal(halfHours.length, 24);
  assert.ok(halfHours.every((row) => /:(00|30)$/.test(row.label)));
  const wholeDays = buildThroughputBuckets([], "days", 1, now);
  assert.ok(wholeDays.every((row) => /^\d{2}\/\d{2}$/.test(row.label)));
});

test("half-day resolution is available for hours and closed for days", () => {
  assert.deepEqual(throughputStepsFor("hours"), [0.5, 1, 2, 4]);
  assert.deepEqual(throughputStepsFor("days"), [1, 2, 4]);
  assert.equal(isThroughputResolution("hours", 0.5), true);
  assert.equal(isThroughputResolution("days", 0.5), false);
});

test("item history labels ledger types and reasons in Hebrew", () => {
  assert.equal(ledgerTypeLabel("opening_balance"), he.mvp.ledgerOpening);
  assert.equal(ledgerTypeLabel("pick"), he.mvp.ledgerPick);
  assert.equal(historyReasonLabel("customer order"), he.mvp.reasonCustomerOrder);
  assert.equal(historyReasonLabel("damaged 2"), `${he.mvp.reasonDamaged} 2`);
});

test("the demo storefront catalog has 100 unique SKUs", () => {
  assert.equal(STOREFRONT_PRODUCTS.length, 100);
  assert.equal(new Set(STOREFRONT_PRODUCTS.map((item) => item.sku)).size, 100);
});

test("isNetworkError detects fetch failures", () => {
  assert.equal(isNetworkError(new TypeError("Failed to fetch")), true);
  assert.equal(isNetworkError(new Error("NetworkError when attempting")), true);
  assert.equal(isNetworkError(new Error("Scan failed")), false);
  assert.equal(isNetworkError("x"), false);
});

test("notification recipients split on commas and newlines", () => {
  assert.deepEqual(parseRecipientList("tal@playsmart.local, ofir@playsmart.local"), [
    "tal@playsmart.local",
    "ofir@playsmart.local",
  ]);
  assert.deepEqual(parseRecipientList("  "), []);
});

test("notification channels stay on unless a setting turns them off", () => {
  assert.equal(settingEnabled(undefined), true);
  assert.equal(settingEnabled("0"), false);
  assert.deepEqual(
    enabledNotifyChannels({ notify_email: "1", notify_telegram: "0", notify_whatsapp: "1" }),
    ["email", "whatsapp"],
  );
});

test("WhatsApp stays off until a setting turns it on", () => {
  assert.deepEqual(enabledNotifyChannels({}), ["email", "telegram"]);
  assert.deepEqual(enabledNotifyChannels({ notify_whatsapp: "1" }), ["email", "telegram", "whatsapp"]);
});

test("a recipient must fit its channel", () => {
  assert.deepEqual(invalidRecipients("email", ["a@b.co", "123"]), ["123"]);
  assert.deepEqual(invalidRecipients("telegram", ["9255366874", "-100123", "a@b.co"]), ["a@b.co"]);
});

test("failures are grouped and never show the raw provider reply", () => {
  const raw = 'Resend 403: {"message":"The example.com domain is not verified."}';
  const rows = [
    { id: "1", kind: "notify:email", error: raw, status: "open" },
    { id: "2", kind: "notify:email", error: raw, status: "open" },
    { id: "3", kind: "notify:email", error: "Connection timeout", status: "open" },
    { id: "4", kind: "notify:telegram", error: "Bad Request: chat not found", status: "replayed" },
  ];
  const groups = groupFailures(rows);
  assert.deepEqual(groups.map((group) => group.count), [2, 1]);
  assert.equal(JSON.stringify(groups).includes("Resend"), false);
});

test("shop links go to the shop root, also with the old /shop address", () => {
  const before = process.env.NEXT_PUBLIC_SHOP_URL;
  for (const base of ["https://shop.test", "https://shop.test/", "https://shop.test/shop", "https://shop.test/shop/"]) {
    process.env.NEXT_PUBLIC_SHOP_URL = base;
    assert.equal(shopPublicUrl(), "https://shop.test/");
    assert.equal(shopPublicUrl("/cart"), "https://shop.test/cart");
  }
  if (before === undefined) delete process.env.NEXT_PUBLIC_SHOP_URL;
  else process.env.NEXT_PUBLIC_SHOP_URL = before;
});

test("notification settings are named in the catalog", () => {
  assert.equal(settingEntry("notify_email").name, "התראות בדואר");
  assert.equal(settingEntry("notify_telegram").name.includes("טלגרם"), true);
});

test("every notification setting is grouped, and other settings keep their own card", () => {
  const own = SETTING_CATALOG.map((entry) => entry.key).filter((key) => !isNotificationSetting(key));
  assert.deepEqual(own, ["theme", "email_sender", "pick_quantity_mode", "login_password", "login_passkey", "session_hours", "onboarding_email"]);
});

test("tables split into pages and never show an empty page", () => {
  assert.deepEqual(pageWindow(340, 2, 25), { page: 2, pages: 14, start: 25, end: 50 });
  assert.deepEqual(pageWindow(26, 9, 25), { page: 2, pages: 2, start: 25, end: 26 });
  assert.deepEqual(pageWindow(0, 1, 25), { page: 1, pages: 1, start: 0, end: 0 });
  assert.equal(pageWindow(100, NaN, 25).page, 1);
  assert.equal(parsePageSize("50"), 50);
  assert.equal(parsePageSize("100000"), 25);
});

test("page buttons keep the first, last and nearby pages", () => {
  assert.deepEqual(pageNumbers(1, 1), [1]);
  assert.deepEqual(pageNumbers(1, 14), [1, 2, null, 14]);
  assert.deepEqual(pageNumbers(7, 14), [1, null, 6, 7, 8, null, 14]);
  assert.deepEqual(pageNumbers(3, 5), [1, 2, 3, 4, 5]);
  assert.deepEqual(pageNumbers(4, 14), [1, 2, 3, 4, 5, null, 14]);
});

test("the sender address reads left to right", () => {
  assert.equal(presentCatalogRow("settings", { key: "email_sender", value: "PlaySmart <a@b.co>" }).ltr, true);
  assert.equal(presentCatalogRow("settings", { key: "theme", value: "dark" }).ltr, false);
});

test("settings and policies stay in catalog order", () => {
  const order = parseCatalogOrder("", "settings");
  assert.equal(order[0], "theme");
  assert.equal(order[1], "email_sender");
  const rows = sortCatalogRows(
    [
      { key: "notify_email" },
      { key: "theme" },
      { key: "email_sender" },
    ],
    order,
  );
  assert.deepEqual(rows.map((row) => row.key).slice(0, 3), ["theme", "email_sender", "notify_email"]);
});

test("the build and release steps never seed data or edit users", () => {
  const { scripts } = JSON.parse(readFileSync("package.json", "utf8")) as {
    scripts: Record<string, string>;
  };
  assert.equal(scripts.build, "next build");
  assert.equal(scripts.release, "node scripts/migrate.mjs");
  assert.equal(scripts.prebuild ?? scripts.postbuild, undefined);
});

test("no script or seed switches off the ledger guard", () => {
  const files = [
    ...readdirSync("scripts", { recursive: true, encoding: "utf8" }).filter((file) => /\.\w+$/.test(file)).filter((name) => name !== "unit-tests.ts").map((name) => `scripts/${name}`),
    ...readdirSync("src/db").map((name) => `src/db/${name}`),
  ];
  const offenders = files.filter((file) => /disable\s+trigger/i.test(readFileSync(file, "utf8")));
  assert.deepEqual(offenders, []);
});

const forecastItem = { productId: "a", sku: "PS-A", description: "פריט", available: 40, incoming: 0 };
const forecastOptions = { today: "2026-06-01", leadDays: 14, coverDays: 28 };
/** One unit a day for the given number of weeks, ending yesterday. */
function steadySales(weeks: number, perDay = 1, productId = "a"): DailySale[] {
  return Array.from({ length: weeks * 7 }, (_, i) => ({
    productId,
    day: addDays(forecastOptions.today, -1 - i),
    quantity: perDay,
  }));
}

test("steady sales give a steady forecast and an exact stock-out day", () => {
  const [row] = buildForecast([forecastItem], steadySales(12), forecastOptions).rows;
  assert.equal(row.next28, 28);
  assert.equal(row.stockoutDay, addDays(forecastOptions.today, 40));
  assert.ok(row.expected.every((week) => week === 7));
});

test("the suggested quantity is demand plus safety, less stock and open orders", () => {
  const low = { ...forecastItem, available: 5, incoming: 3 };
  const [row] = buildForecast([low], steadySales(12), forecastOptions).rows;
  assert.equal(row.state, "now");
  assert.equal(row.orderByDay, forecastOptions.today);
  assert.equal(row.reason.position, 8);
  assert.equal(row.reason.demand, 42);
  assert.equal(row.suggestedQty, row.reason.demand + row.reason.safety - 8);
});

test("open purchase orders delay the next order but not the shelf running out", () => {
  const low = { ...forecastItem, available: 5 };
  const run = (incoming: number) => buildForecast([{ ...low, incoming }], steadySales(12), forecastOptions).rows[0];
  assert.equal(run(0).state, "now");
  assert.equal(run(100).state, "ok");
  assert.equal(run(100).suggestedQty, 0);
  assert.equal(run(100).stockoutDay, run(0).stockoutDay);
});

test("units already promised to waiting orders are added to the order", () => {
  const short = { ...forecastItem, available: -6 };
  const [row] = buildForecast([short], steadySales(12), forecastOptions).rows;
  assert.equal(row.stockoutDay, forecastOptions.today);
  assert.equal(row.suggestedQty, row.reason.demand + row.reason.safety + 6);
});

test("a product with no sales is never suggested, and today's sales are left out", () => {
  const other = { ...forecastItem, productId: "b", sku: "PS-B", available: 0 };
  const today = { productId: "a", day: forecastOptions.today, quantity: 500 };
  const { rows } = buildForecast([forecastItem, other], [...steadySales(12), today], forecastOptions);
  assert.equal(rows.find((row) => row.productId === "a")?.next28, 28);
  const idle = rows.find((row) => row.productId === "b");
  assert.equal(idle?.state, "no_sales");
  assert.equal(idle?.suggestedQty, 0);
});

test("a new product is not dragged down by the weeks before it was on sale", () => {
  const fresh = { ...forecastItem, productId: "b", sku: "PS-B" };
  const sales = [...steadySales(60), ...steadySales(6, 2, "b")];
  const row = buildForecast([forecastItem, fresh], sales, forecastOptions).rows.find((r) => r.productId === "b");
  assert.equal(row?.next28, 56);
});

test("holidays follow the Hebrew calendar, including a leap year", () => {
  assert.equal(holidayOn("2026-12-05"), "hanukkah");
  assert.equal(holidayOn("2026-03-03"), "purim");
  assert.equal(holidayOn("2027-03-23"), "purim");
  assert.equal(holidayOn("2027-02-21"), null);
  assert.equal(holidayOn("2027-04-22"), "passover");
  assert.equal(holidayOn("2026-09-12"), "rosh_hashana");
  assert.deepEqual(seasonDays("2027-03-01", 3), [null, "purim", "purim"]);
});

test("a holiday rise is learned and moves with the holiday", () => {
  const today = "2027-02-20";
  const seasons = seasonDays(addDays(today, -104 * 7), 104 * 7);
  const sales = seasons.map((season, i) => ({
    productId: "a",
    day: addDays(today, i - 104 * 7),
    quantity: season === "purim" ? 20 : 10,
  }));
  const result = buildForecast([{ ...forecastItem, available: 5000 }], sales, { ...forecastOptions, today });
  const purim = result.seasons.find((season) => season.id === "purim");
  assert.equal(purim?.startsOn, "2027-03-02");
  assert.ok(purim && purim.liftPct >= 85 && purim.liftPct <= 115, `lift ${purim?.liftPct}`);
  assert.ok(result.rows[0].expected[2] > result.rows[0].expected[0] * 1.7);
});

test("growing sales in a short history are not mistaken for a holiday", () => {
  const today = "2026-12-30";
  const day = (ago: number) => addDays(today, -ago);
  const steady = Array.from({ length: 70 }, (_, i) => ({ productId: "a", day: day(i + 1), quantity: 1 }));
  // The rest of the shop only took off after Hanukkah.
  const others = Array.from({ length: 70 }, (_, i) => ({ productId: "b", day: day(i + 1), quantity: i < 14 ? 60 : 5 }));
  const items = [forecastItem, { ...forecastItem, productId: "b", sku: "PS-B" }];
  const { rows } = buildForecast(items, [...steady, ...others], { ...forecastOptions, today });
  assert.equal(rows.find((row) => row.productId === "a")?.next28, 28);
});

test("the check on past weeks never sees the weeks it is checked against", () => {
  const quiet = steadySales(30).filter((sale) => sale.day < addDays(forecastOptions.today, -56));
  const loud = steadySales(8, 10);
  const { accuracy } = buildForecast([forecastItem], [...quiet, ...loud], forecastOptions);
  assert.equal(accuracy?.errorPct, 90);
});

test("sample sales are the same every time and give a useful mix", () => {
  const items = Array.from({ length: 60 }, (_, i) => ({
    ...forecastItem,
    productId: `p${i}`,
    sku: `PS-${1001 + i}`,
  }));
  const sales = sampleSales(items, forecastOptions.today);
  assert.deepEqual(sales, sampleSales(items, forecastOptions.today));
  assert.ok(sales.every((sale) => sale.day < forecastOptions.today && Number.isInteger(sale.quantity)));
  const { rows } = buildForecast(items, sales, forecastOptions);
  assert.ok(rows.some((row) => row.state === "now") && rows.some((row) => row.state === "ok"));
});

test("forecast settings are checked", () => {
  assert.deepEqual(forecastQuerySchema.parse({}), { source: "real", leadDays: 14, coverDays: 28 });
  for (const bad of [{ leadDays: "0" }, { leadDays: "x" }, { coverDays: "900" }, { source: "other" }]) {
    assert.equal(forecastQuerySchema.safeParse(bad).success, false);
  }
});

/** Orders for one or more products. Days count back from today; 1 is yesterday. */
type Sale = { ago: number; quantity: number; price?: number; code?: string; product?: string; first?: boolean; discount?: number };
function insightsFor(sales: Sale[], extra: Partial<InsightInput> = {}) {
  const orderRows: SaleOrder[] = [];
  const lineRows: SaleLine[] = [];
  sales.forEach((sale, i) => {
    orderRows.push({
      id: `o${i}`,
      day: addDays("2026-06-01", -sale.ago),
      code: sale.code ?? null,
      discount: sale.discount ?? 0,
      channel: "website",
      store: false,
      firstOrder: sale.first ?? false,
    });
    lineRows.push({ orderId: `o${i}`, productId: sale.product ?? "a", quantity: sale.quantity, unitPrice: sale.price ?? 10 });
  });
  return buildInsights({
    today: "2026-06-01",
    days: 28,
    orders: orderRows,
    lines: lineRows,
    products: ["a", "b"].map((id) => ({ productId: id, sku: `PS-${id}`, description: id, category: null })),
    coupons: [{ code: "NOA10", influencer: "נועה", commissionPct: 10 }, { code: "SUMMER", influencer: null, commissionPct: 0 }],
    lifts: {},
    emptyDays: new Map(),
    firstSold: new Map([["a", "2025-01-01"], ["b", "2025-01-01"]]),
    comparable: true,
    ...extra,
  });
}
const daily = (from: number, to: number, sale: Partial<Sale> = {}): Sale[] =>
  Array.from({ length: to - from + 1 }, (_, i) => ({ ago: from + i, quantity: 1, ...sale }));

test("each role lands on its own business view", () => {
  assert.equal(biViewsFor(["marketing"])[0], "marketing");
  assert.equal(biViewsFor(["sales"])[0], "sales");
  assert.equal(biViewsFor(["ops"])[0], "operations");
  assert.equal(biViewsFor(["purchasing"])[0], "operations");
  assert.deepEqual(biViewsFor(["admin"]), ["management", "marketing", "sales", "operations"]);
  assert.deepEqual(biViewsFor(["picker"]), []);
  assert.equal(canOpenBiView(["sales"], "marketing"), false);
  assert.equal(canAccess(["picker"], "bi"), false);
  assert.equal(canAccess(["purchasing"], "bi"), true);
});

test("influencer results use net sales, any letter case, and count new customers", () => {
  const { influencers, totals } = insightsFor([
    { ago: 1, quantity: 10, code: " noa10 ", discount: 10, first: true },
    { ago: 2, quantity: 10, code: "NOA10" },
    { ago: 3, quantity: 20 },
    { ago: 4, quantity: 1, code: "SUMMER" },
    { ago: 40, quantity: 1, code: "NOA10" },
  ]);
  const noa = influencers[0];
  assert.equal(noa.name, "נועה");
  assert.deepEqual([noa.orders, noa.previousOrders, noa.revenue, noa.commission], [2, 1, 190, 19]);
  assert.equal(noa.newCustomerPct, 50);
  assert.equal(influencers[1].known, false);
  assert.equal(influencers[1].commission, 0);
  assert.equal(totals.influencerPct, 50);
  assert.equal(totals.revenue, 400);
});

test("small swings are not called a trend", () => {
  assert.equal(trendOf(12, 9), "steady");
  assert.equal(trendOf(4, 0), "steady");
  assert.equal(trendOf(60, 28), "up");
  assert.equal(trendOf(5, 28), "down");
});

test("a rise is linked to the influencer whose code brought it", () => {
  const { products } = insightsFor([...daily(1, 56), ...daily(1, 28, { quantity: 2, code: "NOA10" })]);
  assert.deepEqual(products[0].reasons, [{ kind: "influencer", influencer: "נועה", units: 56, of: 84 }]);
});

test("a drop is linked to days without stock", () => {
  const { products } = insightsFor([...daily(20, 28), ...daily(29, 56)], {
    emptyDays: new Map([["a", { now: 19, before: 0 }]]),
  });
  assert.equal(products[0].trend, "down");
  assert.deepEqual(products[0].reasons, [{ kind: "stock", days: 19 }]);
});

test("a lower price can explain a rise but never a drop", () => {
  const rise = insightsFor([...daily(1, 28, { quantity: 3, price: 8 }), ...daily(29, 56)]);
  assert.deepEqual(rise.products[0].reasons, [{ kind: "price", changePct: -20 }]);
  const drop = insightsFor([...daily(1, 28, { price: 8 }), ...daily(29, 56, { quantity: 3 })]);
  assert.deepEqual(drop.products[0].reasons, [{ kind: "unknown" }]);
});

test("one large order and a new product are named as such", () => {
  const bulk = insightsFor([...daily(1, 56), { ago: 5, quantity: 60 }]);
  assert.deepEqual(bulk.products[0].reasons, [{ kind: "bulk", units: 60, of: 88 }]);
  const fresh = insightsFor(daily(1, 20), { firstSold: new Map([["a", "2026-05-12"]]) });
  assert.deepEqual(fresh.products[0].reasons, [{ kind: "new", since: "2026-05-12" }]);
});

test("the end of a season explains a drop after it", () => {
  // 28 days ending 1 January 2027, against the four weeks around Hanukkah.
  const { products } = insightsFor([], {
    today: "2026-12-29",
    lifts: { hanukkah: 1 },
    orders: [
      { id: "x", day: "2026-11-20", code: null, discount: 0, channel: "website", store: false, firstOrder: false },
      { id: "y", day: "2026-12-20", code: null, discount: 0, channel: "website", store: false, firstOrder: false },
      ...Array.from({ length: 9 }, (_, i) => ({
        id: `x${i}`, day: "2026-11-21", code: null, discount: 0, channel: "website", store: false, firstOrder: false,
      })),
    ],
    lines: [
      { orderId: "x", productId: "a", quantity: 20, unitPrice: 1 },
      ...Array.from({ length: 9 }, (_, i) => ({ orderId: `x${i}`, productId: "a", quantity: 20, unitPrice: 1 })),
      { orderId: "y", productId: "a", quantity: 110, unitPrice: 1 },
    ],
  });
  assert.equal(products[0].trend, "down");
  const [reason] = products[0].reasons;
  assert.ok(reason.kind === "season" && reason.season === "hanukkah" && reason.ending);
});

test("without an earlier period there are no trends and no reasons", () => {
  const { products } = insightsFor(daily(1, 28, { quantity: 5 }), { comparable: false });
  assert.equal(products[0].changePct, null);
  assert.deepEqual(products[0].reasons, []);
});

test("an empty shelf is counted only for days with nothing at all", () => {
  const moves = [
    { day: "2026-05-01", change: 5 },
    { day: "2026-05-11", change: -5 },
    { day: "2026-05-15", change: 3 },
  ];
  assert.equal(countEmptyDays(moves, "2026-05-10", 10), 3);
});

test("sample orders are repeatable, and named as samples", () => {
  const items = STOREFRONT_PRODUCTS.map((item) => ({
    productId: item.sku, sku: item.sku, description: item.description, category: item.category,
    consumerPrice: Number(item.consumerPrice),
  }));
  const sample = sampleOrders(items, "2026-12-29", 28);
  assert.deepEqual(sample.orders, sampleOrders(items, "2026-12-29", 28).orders);
  assert.ok(SAMPLE_COUPONS.every((coupon) => coupon.influencer?.includes("(דוגמה)")));
  const kinds = new Set(
    buildInsights({ today: "2026-12-29", days: 28, products: items, coupons: SAMPLE_COUPONS, lifts: {}, comparable: true, ...sample })
      .products.flatMap((product) => product.reasons.map((reason) => reason.kind)),
  );
  for (const kind of ["influencer", "price", "stock"] as const) assert.ok(kinds.has(kind), kind);
});

test("insight requests are checked", () => {
  assert.deepEqual(insightsQuerySchema.parse({ view: "marketing", days: "90" }), { view: "marketing", days: 90, source: "real" });
  for (const bad of [{}, { view: "operations" }, { view: "sales", days: "5" }]) {
    assert.equal(insightsQuerySchema.safeParse(bad).success, false);
  }
});

const reportInput = (over: Partial<ReportInput> = {}): ReportInput => ({
  today: "2026-12-29",
  period: { from: "2026-12-23", to: "2026-12-29" },
  now: new Date("2026-12-29T12:00:00Z"),
  orders: [],
  lines: [],
  openOrders: [],
  recentUnits: new Map(),
  products: [],
  coupons: [],
  firstOrderDay: null,
  ...over,
});
const reportProduct = (productId: string, over = {}) => ({
  productId,
  sku: productId,
  description: productId,
  onHand: 10,
  available: 10,
  stockAgeDays: 100,
  ...over,
});

test("report takes an order discount once, and splits it between the products", () => {
  const report = buildReport(
    reportInput({
      orders: [{ id: "o1", day: "2026-12-28", code: "save", discount: 20 }],
      lines: [
        { orderId: "o1", productId: "a", quantity: 1, amount: 50 },
        { orderId: "o1", productId: "b", quantity: 3, amount: 150 },
      ],
      products: [reportProduct("a"), reportProduct("b"), reportProduct("c")],
      coupons: [{ code: "SAVE", influencer: "דנה", commissionPct: 10 }],
    }),
  );
  assert.equal(report.totals.revenue, 180);
  assert.deepEqual(report.influencers, [
    { name: "דנה", known: true, orders: 1, revenue: 180, discount: 20, commission: 18 },
  ]);
  assert.deepEqual(report.bestSellers.map((row) => [row.productId, row.units, row.revenue]), [
    ["b", 3, 135],
    ["a", 1, 45],
  ]);
  assert.deepEqual(report.idleStock.map((row) => row.productId), ["c"]);
});

test("report compares only when orders go back far enough", () => {
  const orders = [
    { id: "now", day: "2026-12-29", code: null, discount: 0 },
    { id: "before", day: "2026-12-22", code: null, discount: 0 },
  ];
  assert.equal(buildReport(reportInput({ orders, firstOrderDay: "2026-12-22" })).previous, null);
  const report = buildReport(reportInput({ orders, firstOrderDay: "2026-12-16" }));
  assert.equal(report.previous?.orders, 1);
  assert.equal(report.totals.orders, 1);
});

test("report shows open orders in work order and counts the late ones", () => {
  const { stages } = buildReport(
    reportInput({
      openOrders: [
        { status: "in_packing", createdAt: new Date("2026-12-29T10:00:00Z") },
        { status: "on_hold", createdAt: new Date("2026-12-27T12:00:00Z") },
      ],
    }),
  );
  assert.equal(stages[0].status, "on_hold");
  assert.deepEqual([stages[0].count, stages[0].late, stages[0].oldestHours], [1, 1, 48]);
  assert.equal(stages.find((row) => row.status === "in_packing")?.late, 0);
});

test("report lists stock that is running out, and leaves new stock out of the unsold list", () => {
  const report = buildReport(
    reportInput({
      recentUnits: new Map([["low", 28], ["fine", 28]]),
      products: [
        reportProduct("low", { available: 5 }),
        reportProduct("fine", { available: 50 }),
        reportProduct("new", { stockAgeDays: 2 }),
        reportProduct("empty", { onHand: 0 }),
      ],
    }),
  );
  assert.deepEqual(report.lowStock.map((row) => [row.productId, row.daysLeft]), [["low", 5]]);
  assert.deepEqual(report.idleStock.map((row) => row.productId).sort(), ["fine", "low"]);
});

test("periods include both days, keep empty days, and refuse bad dates", () => {
  assert.deepEqual(lastDays("2026-12-29", 7), { from: "2026-12-23", to: "2026-12-29" });
  assert.deepEqual(previousPeriod({ from: "2026-12-23", to: "2026-12-29" }), { from: "2026-12-16", to: "2026-12-22" });
  assert.deepEqual(
    bucketDays({ from: "2026-12-27", to: "2026-12-29" }, new Map([["2026-12-28", 4]])).map((row) => row.value),
    [0, 4, 0],
  );
  const weeks = bucketDays(lastDays("2026-12-29", 90), new Map([["2026-12-29", 1]]));
  assert.equal(weeks.length, 13);
  assert.deepEqual([weeks.at(-1)?.to, weeks.at(-1)?.value], ["2026-12-29", 1]);
  for (const bad of [
    { from: "2026-12-29", to: "2026-12-28" },
    { from: "2026-02-30", to: "2026-03-02" },
    { from: "2020-01-01", to: "2026-01-01" },
    { from: "x", to: "" },
  ]) {
    assert.equal(periodSchema.safeParse(bad).success, false);
  }
});

test("buttons say what they add, and every logged action has a Hebrew name", () => {
  assert.equal(he.users.add, "הוסף משתמש");
  assert.equal(readFileSync("src/i18n/he.ts", "utf8").includes("פתיחת טופס"), false);
  const labels: Record<string, string> = he.audit.actions;
  const source = ["mvp", "pick", "pack", "handover", "holds", "allocate", "orders"]
    .map((name) => readFileSync(`src/domain/${name}.ts`, "utf8"))
    .join("\n");
  for (const [, name] of source.matchAll(/recordAudit\(\{[^}]*?action: "([a-z_]+)"/g)) {
    assert.ok(labels[name], `no Hebrew name for ${name}`);
  }
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
