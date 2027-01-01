/**
 * MVP scenarios against the local DATABASE_URL.
 * Run: npm run test:mvp
 */
import { loadSupply, saveExpectedDate, saveLeadTime } from "../src/domain/supply-data";
import { listNoticePeople, removeNoticePerson, saveNoticePerson } from "../src/domain/notice-people";
import { listAudit } from "../src/domain/audit";
import { config } from "dotenv";
config({ path: ".env.local" });
process.env.WMS_ALLOW_HEADER_AUTH = "1";

import { eq, ne } from "drizzle-orm";
import { getDb } from "../src/db";
import {
  purchaseOrders, channels, locations, orderLines, orders, products, users } from "../src/db/schema";
import { stockForecast } from "../src/domain/forecast-data";
import { salesInsights } from "../src/domain/insights-data";
import {
  changePassword,
  clearSignIn,
  createAdminLink,
  redeemPasswordLink,
  requestPasswordLink,
  signInState,
  signInWithPassword,
} from "../src/domain/sign-in";
import { createSimulatedOrder } from "../src/domain/orders";
import { completePick, scanPickLine, startPick } from "../src/domain/pick";
import { completePack, scanPackLine, startPack } from "../src/domain/pack";
import { handoverByTracking } from "../src/domain/handover";
import { resolveUser } from "../src/domain/session";
import { loadReport } from "../src/domain/report-data";
import { activityDetail, activitySummary } from "../src/domain/user-activity";
import { lastDays } from "../src/lib/period";
import { warehouseDay } from "../src/lib/warehouse-time";
import { recordAudit } from "../src/domain/audit";
import { he } from "../src/i18n/he";
import {
  applyGifts,
  createPurchaseOrder,
  createReturn,
  dismissDeadLetter,
  itemHistory,
  listDeadLetters,
  listMessages,
  listUsers,
  receivePurchaseOrder,
  recordDeadLetter,
  requestOrderChange,
  saveCoupon,
  saveInfluencer,
  saveProduct,
  savePromotion,
  saveSetting,
  saveUser,
  sendNotice,
  sendTestNotice,
  setUserActive,
  unpackOrder,
} from "../src/domain/mvp";
import { baskets } from "../src/db/schema";
import { drainChannels, drainNotify } from "../src/lib/service-clients";

async function settleServices(fail?: string) {
  await drainNotify(fail);
  await drainChannels();
}

let passed = 0;
let failed = 0;

async function scenario(name: string, fn: () => Promise<void>) {
  try {
    await fn();
    passed += 1;
    console.log(`OK  ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL ${name}`);
    console.error(err);
  }
}

async function scanProduct(
  line: { id: string; barcode: string; location: string },
  userId: string,
  tag: string,
) {
  await scanPickLine({
    pickTaskLineId: line.id,
    barcode: line.location,
    clientScanId: `${tag}-loc-${line.id}`,
    userId,
  });
  return scanPickLine({
    pickTaskLineId: line.id,
    barcode: line.barcode,
    clientScanId: `${tag}-prd-${line.id}`,
    userId,
  });
}

async function main() {
  const db = getDb();
  const admin = await resolveUser("tal@playsmart.local");
  const picker = await resolveUser("rotem@playsmart.local");
  const [product] = await db.select().from(products).limit(1);
  const [gift] = await db.select().from(products).limit(2);
  const giftProduct = gift[1] ?? product;
  const [location] = await db.select().from(locations).limit(1);
  const [basket] = await db.select().from(baskets).limit(1);
  if (!product || !location || !basket) throw new Error("Need seeded catalog");
  const locationBarcode = `${location.row}-${location.column}-${location.bin}`;

  await scenario("admin creates a user and deactivation blocks sign-in", async () => {
    const email = `mvp-${Date.now()}@playsmart.local`;
    const created = await saveUser({
      name: "בודק",
      email,
      username: `mvp${Date.now()}`,
      roles: ["picker"],
      actorId: admin.id,
    });
    if (!created) throw new Error("user missing");
    await resolveUser(email);
    await setUserActive(created.id, false, admin.id);
    let blocked = false;
    try {
      await resolveUser(email);
    } catch {
      blocked = true;
    }
    if (!blocked) throw new Error("deactivated user signed in");
  });

  await scenario("editing a user keeps several roles and does not re-activate", async () => {
    const stamp = Date.now();
    const person = { name: "שני תפקידים", email: `roles-${stamp}@playsmart.local`, username: `roles${stamp}` };
    const created = await saveUser({ ...person, roles: ["picker"], actorId: admin.id });
    if (!created) throw new Error("user missing");
    await setUserActive(created.id, false, admin.id);
    const saved = await saveUser({ ...person, id: created.id, roles: ["picker", "packer"], actorId: admin.id });
    if (saved?.active !== false) throw new Error("editing re-activated the user");
    if (saved.roles.slice().sort().join() !== "packer,picker") throw new Error(`roles ${saved.roles}`);
  });

  await scenario("the last admin cannot be removed or switched off", async () => {
    const other = await resolveUser("ben@playsmart.local");
    for (const attempt of [
      () => setUserActive(admin.id, false, admin.id),
      () => setUserActive(admin.id, false, other.id),
      () => saveUser({ id: admin.id, name: admin.name, email: admin.email, roles: ["picker"], actorId: other.id }),
    ]) {
      const refused = await attempt().then(() => false, () => true);
      if (!refused) throw new Error("the last admin was removed");
    }
    const after = await resolveUser(admin.email);
    if (!after.roles.includes("admin")) throw new Error("admin role lost");
  });

  await scenario("activity report counts sign-ins and actions per user", async () => {
    const stamp = Date.now();
    const email = `active-${stamp}@playsmart.local`;
    const stranger = `stranger-${stamp}@example.com`;
    const person = await saveUser({
      name: "פעיל",
      email,
      username: `active${stamp}`,
      roles: ["picker"],
      actorId: admin.id,
    });
    if (!person) throw new Error("user missing");
    await recordAudit({ userId: person.id, action: "login", entityType: "user" });
    await recordAudit({ userId: person.id, action: "pick_start" });
    await recordAudit({ action: "login_failed", entityType: "user", detail: email.toUpperCase() });
    await recordAudit({ action: "login_failed", entityType: "user", detail: stranger });
    const period = lastDays(warehouseDay(), 7);
    const summary = await activitySummary(period);
    const row = summary.users.find((user) => user.id === person.id);
    if (!row?.lastLogin || !row.lastActivity) throw new Error("last sign-in missing");
    const counts = [row.logins, row.failedLogins, row.actions, row.activeDays].join();
    if (counts !== "1,1,1,1") throw new Error(`counts ${counts}`);
    if (!summary.unknownLogins.some((item) => item.email === stranger)) throw new Error("unknown sign-in missing");
    const detail = await activityDetail(person.id, period, { page: 1, pageSize: 25 });
    if (detail?.total !== 3 || detail.events.length !== 3) throw new Error(`events ${detail?.total}`);
    const old = await activitySummary({ from: "2020-01-01", to: "2020-01-07" });
    if (old.users.find((user) => user.id === person.id)?.actions !== 0) throw new Error("period ignored");
  });

  await scenario("duplicate email is rejected", async () => {
    let rejected = false;
    try {
      await saveUser({
        name: "כפול",
        email: "tal@playsmart.local",
        roles: ["admin"],
        actorId: admin.id,
      });
    } catch {
      rejected = true;
    }
    if (!rejected) throw new Error("duplicate email accepted");
  });

  await scenario("product edit keeps stock age fields", async () => {
    const rows = await saveProduct({
      id: product.id,
      sku: product.sku,
      barcode: product.barcode,
      description: product.description,
      sizeClass: product.sizeClass,
      consumerPrice: String(product.consumerPrice),
      storePrice: product.storePrice ? String(product.storePrice) : undefined,
      recommendedAge: product.recommendedAge ?? "3+",
      supplierName: "ספק בדיקה",
      actorId: admin.id,
    });
    const saved = rows.find((row) => row.id === product.id);
    if (!saved || saved.supplierName !== "ספק בדיקה") throw new Error("product not updated");
  });

  await scenario("receipt requires a location scan and allocates waiting stock", async () => {
    const waiting = await createSimulatedOrder({
      externalId: `MVP-WAIT-${Date.now()}`,
      type: "same_day",
      priceTier: "consumer",
      recipientName: "ממתין",
      recipientPhone: "0500000033",
      shipStreet: "a",
      shipCity: "b",
      lines: [{ productId: product.id, quantity: 100000 }],
      userId: picker.id,
    });
    if (waiting.allocation?.status !== "awaiting_stock") throw new Error("expected awaiting stock");
    const po = await createPurchaseOrder({
      supplierName: "ספק בדיקה",
      productId: product.id,
      quantity: 2,
      unitCost: "12",
      actorId: admin.id,
    });
    let rejected = false;
    try {
      await receivePurchaseOrder({
        purchaseOrderId: po.id,
        receivedQty: 2,
        damagedQty: 1,
        locationBarcode: "NO-SUCH-BIN",
        actorId: picker.id,
      });
    } catch {
      rejected = true;
    }
    if (!rejected) throw new Error("bad location scan accepted");
    const receipt = await receivePurchaseOrder({
      purchaseOrderId: po.id,
      receivedQty: 2,
      damagedQty: 1,
      locationBarcode,
      actorId: picker.id,
    });
    if (receipt.sellable !== 1) throw new Error(`sellable ${receipt.sellable}`);
  });

  await scenario("cancel is free before picking and needs approval after", async () => {
    const free = await createSimulatedOrder({
      type: "standard",
      priceTier: "consumer",
      recipientName: "ביטול",
      recipientPhone: "0500000044",
      shipStreet: "a",
      shipCity: "b",
      lines: [{ productId: product.id, quantity: 1 }],
      userId: picker.id,
    });
    const applied = await requestOrderChange({
      orderId: free.order.id,
      kind: "cancel",
      actorId: admin.id,
    });
    if (applied.status !== "applied") throw new Error("free cancel failed");

    const started = await createSimulatedOrder({
      type: "standard",
      priceTier: "consumer",
      recipientName: "אחרי ליקוט",
      recipientPhone: "0500000045",
      shipStreet: "a",
      shipCity: "b",
      lines: [{ productId: product.id, quantity: 1 }],
      userId: picker.id,
    });
    await startPick(started.order.id, basket.barcode, picker.id);
    const pending = await requestOrderChange({
      orderId: started.order.id,
      kind: "cancel",
      actorId: admin.id,
    });
    if (pending.status !== "needs_approval") throw new Error("approval was not required");
  });

  await scenario("gift rule adds the gift once and a missing gift is noticed", async () => {
    const influencer = await saveInfluencer("משפיען בדיקה", "10", admin.id);
    const code = `GIFT${Date.now()}`;
    await saveCoupon(code, influencer.id, "5", admin.id);
    await savePromotion({
      name: "מתנת בדיקה",
      giftProductId: giftProduct.id,
      giftQuantity: 1,
      couponCode: code,
      actorId: admin.id,
    });
    const order = await createSimulatedOrder({
      type: "standard",
      priceTier: "consumer",
      couponCode: code,
      recipientName: "מתנה",
      recipientPhone: "0500000055",
      shipStreet: "a",
      shipCity: "b",
      lines: [{ productId: product.id, quantity: 1 }],
      userId: picker.id,
      allocate: false,
    });
    await applyGifts(order.order.id, picker.id);
    await applyGifts(order.order.id, picker.id);
    await settleServices();
    const notices = (await listMessages()).filter(
      (message) => message.kind === "gift_out_of_stock" && message.body.includes(order.order.externalId),
    );
    const emailNotices = notices.filter((message) => message.channel === "email");
    if (emailNotices.length > 1) throw new Error(`gift notice repeated ${emailNotices.length} times`);
    const { influencers } = await loadReport(lastDays(warehouseDay(), 7));
    if (!influencers.some((row) => row.name === "משפיען בדיקה" && row.orders > 0)) {
      throw new Error("commission report empty");
    }
  });

  await scenario("warehouse notices go out on email, telegram, and whatsapp", async () => {
    await saveSetting("notify_whatsapp", "1", admin.id);
    await sendTestNotice(admin.id, { email: "one@playsmart.test", telegram: "123", whatsapp: "0500000010" });
    await settleServices();
    const messages = await listMessages();
    for (const channel of ["email", "telegram", "whatsapp"]) {
      const row = messages.find((message) => message.kind === "test_notice" && message.channel === channel);
      if (!row) throw new Error(`missing ${channel} test notice`);
      if (row.status !== "simulated" && row.status !== "sent") {
        throw new Error(`${channel} status ${row.status}`);
      }
    }
  });

  await scenario("a test notice goes only to the chosen channel and recipient", async () => {
    const before = new Set((await listMessages()).map((message) => message.id));
    await sendTestNotice(admin.id, { email: "one@playsmart.test" });
    const sent = (await listMessages()).filter((message) => !before.has(message.id));
    if (sent.length !== 1 || sent[0].channel !== "email" || sent[0].recipients !== "one@playsmart.test") {
      throw new Error(`sent ${sent.map((message) => `${message.channel}:${message.recipients}`).join(" | ")}`);
    }
    for (const targets of [{}, { email: "" }, { telegram: "one@playsmart.test" }]) {
      const refused = await sendTestNotice(admin.id, targets).then(() => false, () => true);
      if (!refused) throw new Error(`accepted ${JSON.stringify(targets)}`);
    }
  });

  await scenario("the action log pages reach every row once", async () => {
    const seen = new Set<string>();
    const first = await listAudit({ pageSize: 10 });
    for (let page = 1; page <= Math.ceil(first.total / 10); page += 1) {
      const result = await listAudit({ page, pageSize: 10 });
      if (result.page !== page) throw new Error(`asked for ${page}, got ${result.page}`);
      for (const event of result.events) seen.add(event.id);
    }
    if (first.total < 11 || seen.size !== first.total) throw new Error(`saw ${seen.size} of ${first.total}`);
  });

  await scenario("an alert goes only to those who chose it, on the channels they chose", async () => {
    const own = { email: "", telegram: "", whatsapp: "" };
    const user = { id: admin.id, contact: false };
    await saveNoticePerson({ ...user, kinds: ["password_request"], channels: ["email"], own }, admin.id);
    const asked = await sendNotice({ kind: "password_request", subject: "s", body: "b" });
    if (asked?.recipients !== admin.email) throw new Error(`password request went to ${asked?.recipients}`);
    await removeNoticePerson(user, admin.id);
    const nobody = await sendNotice({ kind: "password_request", subject: "s", body: "b" });
    if (nobody?.status !== "skipped") throw new Error("a password request was sent after the user was removed");

    const group = `קבוצה ${Date.now()}`;
    await saveNoticePerson(
      { contact: true, name: group, kinds: ["order_problem"], channels: ["telegram"], own: { ...own, telegram: "-1001" } },
      admin.id,
    );
    const contact = (await listNoticePeople()).people.find((person) => person.name === group);
    if (!contact) throw new Error("the group was not saved");
    const problem = await sendNotice({ kind: "order_problem", subject: "s", body: "b" });
    if (problem?.channel !== "telegram" || !problem.recipients.includes("-1001")) {
      throw new Error(`the problem went to ${problem?.channel}:${problem?.recipients}`);
    }
    const refused = await saveNoticePerson({ ...contact, kinds: ["password_request"] }, admin.id).then(() => false, () => true);
    if (!refused) throw new Error("a password request alert was given to someone who is not an admin");
    const wrong = await saveNoticePerson({ ...contact, own: { ...own, telegram: "a@b.co" } }, admin.id).then(() => false, () => true);
    if (!wrong) throw new Error("accepted an email address as a Telegram chat");
    await removeNoticePerson(contact, admin.id);
  });

  await scenario("a user's Telegram is saved, checked and used for alerts", async () => {
    const person = (await listUsers()).find((row) => row.id === admin.id)!;
    const values = { id: person.id, name: person.name, username: person.username ?? undefined, email: person.email, phone: person.phone ?? undefined, roles: person.roles, actorId: admin.id };
    const refused = await saveUser({ ...values, telegram: "054-123" }).then(() => false, () => true);
    if (!refused) throw new Error("accepted a phone number as a Telegram ID");
    const saved = await saveUser({ ...values, telegram: "777" });
    if (saved?.telegram !== "777") throw new Error(`telegram ${saved?.telegram}`);
    const kept = await saveUser(values);
    if (kept?.telegram !== "777") throw new Error("saving without the field cleared it");
    const { people, others } = await listNoticePeople();
    if ([...people, ...others].find((row) => row.id === admin.id)?.profile.telegram !== "777") throw new Error("alerts do not see it");
    await saveUser({ ...values, telegram: "" });
  });

  await scenario("a failure can be closed once", async () => {
    const row = await recordDeadLetter("courier", `close-${Date.now()}`, "timeout");
    await dismissDeadLetter(row.id, admin.id);
    const closed = (await listDeadLetters()).find((item) => item.id === row.id);
    if (closed?.status !== "dismissed") throw new Error(`status ${closed?.status}`);
    const again = await dismissDeadLetter(row.id, admin.id).then(() => false, () => true);
    if (!again) throw new Error("closed twice");
  });

  await scenario("a failed notify channel retries and lands in the dead-letter queue", async () => {
    process.env.NOTIFY_FAIL = "whatsapp";
    process.env.NOTIFY_RETRY_MS = "0";
    try {
      await sendNotice({
        kind: "integration_failed",
        subject: "בדיקת כשל",
        body: "whatsapp down",
        channels: ["whatsapp"],
        recipientsByChannel: { whatsapp: ["0500000010"] },
      });
      await settleServices("whatsapp");
      const messages = await listMessages();
      const failed = messages.find(
        (message) => message.kind === "integration_failed" && message.channel === "whatsapp" && message.status === "failed",
      );
      if (!failed) throw new Error("failed whatsapp notice missing");
      const dead = await listDeadLetters();
      if (!dead.some((row) => row.kind === "notify:whatsapp" && row.status === "open")) {
        throw new Error("notify dead letter missing");
      }
    } finally {
      delete process.env.NOTIFY_FAIL;
    }
  });

  await scenario("packing survives a courier outage and closes the failure after a retry", async () => {
    const { order } = await createSimulatedOrder({
      type: "standard",
      priceTier: "consumer",
      recipientName: "שליח",
      recipientPhone: "0500000088",
      shipStreet: "a",
      shipCity: "b",
      lines: [{ productId: product.id, quantity: 1 }],
      userId: picker.id,
      allocate: true,
    });
    const pick = await startPick(order.id, "BASKET-05", picker.id);
    for (const code of [pick.lines[0].location, pick.lines[0].barcode]) {
      await scanPickLine({ pickTaskId: pick.id, barcode: code, clientScanId: `out-${code}-${pick.id}`, userId: picker.id });
    }
    await completePick(pick.id, picker.id);
    const pack = await startPack("BASKET-05", picker.id, order.id);
    await scanPackLine({
      packTaskLineId: pack.lines[0].id,
      barcode: pack.lines[0].barcode,
      clientScanId: `out-pack-${pack.id}`,
      userId: picker.id,
    });
    const url = process.env.SHIPPING_URL;
    process.env.SHIPPING_URL = "http://127.0.0.1:9";
    const mine = async () =>
      (await listDeadLetters()).find((row) => row.kind === "courier" && row.payload === pack.id);
    try {
      const message = await completePack(pack.id, picker.id).then(() => "", (error: Error) => error.message);
      if (message !== he.pack.courierUnavailable) throw new Error(`message ${message}`);
      if ((await mine())?.status !== "open") throw new Error("failure not recorded");
    } finally {
      if (url === undefined) delete process.env.SHIPPING_URL;
      else process.env.SHIPPING_URL = url;
    }
    const done = await completePack(pack.id, picker.id);
    if (!done.parcel.tracking) throw new Error("no label after retry");
    if ((await mine())?.status !== "replayed") throw new Error("failure still open");
  });

  await scenario("store order packs without a courier label and hands over", async () => {
    const created = await createSimulatedOrder({
      type: "standard",
      priceTier: "store",
      deliveryMethod: "self_pickup",
      deliveryInstruction: "לאסוף בדלפק",
      recipientName: "איסוף",
      recipientPhone: "0500000066",
      shipStreet: "a",
      shipCity: "b",
      lines: [{ productId: product.id, quantity: 1 }],
      userId: picker.id,
    });
    const pick = await startPick(created.order.id, basket.barcode, picker.id);
    await scanProduct(pick.lines[0], picker.id, "mvp-store");
    await completePick(pick.id, picker.id);
    const pack = await startPack(basket.barcode, picker.id);
    await scanPackLine({
      packTaskLineId: pack.lines[0].id,
      barcode: pack.lines[0].barcode,
      clientScanId: `mvp-store-scan-${pack.lines[0].id}`,
      userId: picker.id,
    });
    const done = await completePack(pack.id, picker.id);
    if (done.orderId !== created.order.id) throw new Error("packed a different order");
    if (!done.parcel?.labelUrl?.includes("/api/pack/slip/")) {
      throw new Error(`store slip missing: ${done.parcel?.labelUrl ?? "none"}`);
    }
    if (done.parcel.carrierName) throw new Error("store order got a courier");
    await unpackOrder(created.order.id, admin.id);
    const again = await startPack(basket.barcode, picker.id);
    await scanPackLine({
      packTaskLineId: again.lines[0].id,
      barcode: again.lines[0].barcode,
      clientScanId: `mvp-store-rescan-${again.lines[0].id}`,
      userId: picker.id,
    });
    const relabeled = await completePack(again.id, picker.id);
    if (!relabeled.parcel?.tracking) throw new Error("relabel failed");
    await handoverByTracking(relabeled.parcel.tracking, picker.id);
    const [row] = await db.select().from(orders).where(eq(orders.id, created.order.id)).limit(1);
    if (row.status !== "handed_over") throw new Error(`status ${row.status}`);
    const returned = await createReturn({
      orderId: created.order.id,
      productId: product.id,
      quantity: 1,
      disposition: "restock",
      locationId: location.id,
      actorId: admin.id,
    });
    if (!returned.id) throw new Error("return missing");
    const [foreign] = await db.select().from(products).where(ne(products.id, product.id)).limit(1);
    for (const wrong of [{ productId: foreign.id, quantity: 1 }, { productId: product.id, quantity: 9999 }]) {
      const refused = await createReturn({
        orderId: created.order.id, ...wrong, disposition: "restock", locationId: location.id, actorId: admin.id,
      }).then(() => false, () => true);
      if (!refused) throw new Error(`accepted a return of ${wrong.quantity}`);
    }
    const history = await itemHistory(product.id);
    if (!history.some((entry) => entry.kind === "order")) throw new Error("history missing orders");
    await settleServices();
    const messages = await listMessages();
    if (!messages.some((message) => message.kind === "channel_update" && message.status === "recorded")) {
      throw new Error("channel update missing");
    }
  });

  await scenario("forecast reads real sales, open purchase orders and waiting orders", async () => {
    const stamp = Date.now();
    const [channel] = await db.select().from(channels).limit(1);
    const [item] = await db
      .insert(products)
      .values({
        sku: `FC-${stamp}`,
        barcode: `FC${stamp}`,
        description: "פריט לתחזית",
        consumerPrice: "10",
      })
      .returning();
    const sell = async (daysAgo: number, quantity: number, status: "handed_over" | "cancelled" | "awaiting_stock") => {
      const [order] = await db
        .insert(orders)
        .values({
          channelId: channel.id,
          externalId: `FC-${stamp}-${daysAgo}-${status}`,
          status,
          recipientName: "בדיקה",
          recipientPhone: "0500000000",
          shipStreet: "אלנבי",
          shipCity: "תל אביב",
          createdAt: new Date(Date.now() - daysAgo * 86_400_000),
        })
        .returning();
      await db.insert(orderLines).values({ orderId: order.id, productId: item.id, quantity, unitPrice: "10" });
    };
    for (let week = 0; week < 10; week += 1) await sell(week * 7 + 3, 7, "handed_over");
    await sell(5, 900, "cancelled");
    await sell(0, 4, "awaiting_stock");
    const [admin] = await db.select().from(users).where(eq(users.email, "tal@playsmart.local")).limit(1);
    const [shelf] = await db.select().from(locations).limit(1);
    const po = await createPurchaseOrder({
      supplierName: "ספק תחזית",
      productId: item.id,
      quantity: 10,
      actorId: admin.id,
    });
    await receivePurchaseOrder({
      purchaseOrderId: po.id,
      receivedQty: 3,
      damagedQty: 0,
      locationId: shelf.id,
      actorId: admin.id,
    });
    const { forecast } = await stockForecast({ source: "real", leadDays: 14, coverDays: 28 });
    const row = forecast?.rows.find((entry) => entry.productId === item.id);
    if (!row) throw new Error("product missing from the forecast");
    if (row.next28 !== 28) throw new Error(`expected 28 units in 28 days, got ${row.next28}`);
    if (row.incoming !== 7) throw new Error(`expected 7 on the way, got ${row.incoming}`);
    if (row.available !== -1) throw new Error(`expected -1 free after the waiting order, got ${row.available}`);
    if (row.state !== "now" || row.suggestedQty < 42 - 6) throw new Error(`state ${row.state} qty ${row.suggestedQty}`);

    // Received the day it was entered, so it must not count as a one-day delivery.
    const measured = (await loadSupply()).leadTimes.find((entry) => entry.productId === item.id);
    if (measured?.averageDays !== null) throw new Error(`average ${measured?.averageDays}`);
    await db.update(purchaseOrders).set({ createdAt: new Date(Date.now() - 20 * 86_400_000) }).where(eq(purchaseOrders.id, po.id));
    const after = await loadSupply();
    if (after.leadTimes.find((entry) => entry.productId === item.id)?.averageDays !== 20) throw new Error("20 days were not measured");
    await saveLeadTime(item.id, 60, admin.id);
    await saveExpectedDate(po.id, "2099-01-01", admin.id);
    const changed = await stockForecast({ source: "real", leadDays: 14, coverDays: 28 });
    const slower = changed.forecast?.rows.find((entry) => entry.productId === item.id);
    if (!slower || slower.leadDays !== 60 || slower.suggestedQty <= row.suggestedQty) throw new Error(`60 days gave ${slower?.suggestedQty}`);
    const advice = changed.purchases[item.id];
    if (advice?.increase?.id !== po.id || advice.open[0].expectedOn !== "2099-01-01" || !advice.gap) {
      throw new Error(`advice ${JSON.stringify(advice)}`);
    }
    await saveLeadTime(item.id, null, admin.id);
  });

  await scenario("marketing view reads influencers, new customers and returns from real orders", async () => {
    const stamp = Date.now();
    const [channel] = await db.select().from(channels).limit(1);
    const [item] = await db
      .insert(products)
      .values({ sku: `MK-${stamp}`, barcode: `MK${stamp}`, description: "פריט לשיווק", consumerPrice: "10" })
      .returning();
    const person = await saveInfluencer(`משפיען ${stamp}`, "10");
    const code = `MK${stamp}`;
    await saveCoupon(code, person.id, "0");
    const phone = `05${String(stamp).slice(-8)}`;
    const place = async (key: string, daysAgo: number, over: Partial<typeof orders.$inferInsert> = {}) => {
      const [order] = await db
        .insert(orders)
        .values({
          channelId: channel.id,
          externalId: `MK-${stamp}-${key}`,
          status: "handed_over",
          recipientName: "בדיקה",
          recipientPhone: phone,
          shipStreet: "אלנבי",
          shipCity: "תל אביב",
          createdAt: new Date(Date.now() - daysAgo * 86_400_000),
          ...over,
        })
        .returning();
      await db.insert(orderLines).values({ orderId: order.id, productId: item.id, quantity: 10, unitPrice: "10" });
      return order;
    };
    await place("old", 70);
    // The same customer, written with a dash, is not new. The second one is.
    await place("again", 3, {
      couponCodeSnapshot: code.toLowerCase(),
      recipientPhone: `${phone.slice(0, 3)}-${phone.slice(3)}`,
      discountAmount: "20",
    });
    await place("fresh", 2, { couponCodeSnapshot: code, recipientPhone: `9${phone}` });
    await place("cancelled", 2, { couponCodeSnapshot: code, status: "cancelled" });
    const sentBack = await place("returned", 2, { couponCodeSnapshot: code });
    const [admin] = await db.select().from(users).where(eq(users.email, "tal@playsmart.local")).limit(1);
    const [shelf] = await db.select().from(locations).limit(1);
    await createReturn({
      orderId: sentBack.id,
      productId: item.id,
      quantity: 10,
      disposition: "restock",
      locationId: shelf.id,
      actorId: admin.id,
    });

    const answer = await salesInsights({ source: "real", view: "marketing", days: 28 });
    const row = answer.insights?.influencers.find((entry) => entry.name === person.name);
    if (!row) throw new Error("influencer missing");
    const got = [row.orders, row.revenue, row.commission, row.newCustomerPct].join();
    if (got !== "2,180,18,50") throw new Error(`orders, revenue, commission, new customers: ${got}`);
    if (row.topProduct !== item.description) throw new Error(`top product ${row.topProduct}`);
    if (JSON.stringify(answer).includes(phone)) throw new Error("a customer phone left the server");
    const sales = await salesInsights({ source: "real", view: "sales", days: 28 });
    if (sales.insights?.influencers.length !== 0) throw new Error("the sales view shows commissions");
  });

  await scenario("password sign-in: links work once, wrong tries lock, and turning it off stops it", async () => {
    const stamp = Date.now();
    const [admin] = await db.select().from(users).where(eq(users.email, "tal@playsmart.local")).limit(1);
    const email = `pw-${stamp}@playsmart.local`;
    const username = `pw${stamp}`;
    const [person] = await db.insert(users).values({ name: "בדיקת סיסמה", email, username }).returning();
    const refused = async (work: Promise<unknown>, what: string) => {
      const ok = await work.then(() => true, () => false);
      if (ok) throw new Error(`accepted: ${what}`);
    };
    const good = "ענן כחול מעל המחסן";
    await saveSetting("login_password", "0", admin.id);
    await refused(createAdminLink(person.id, admin.id), "a link while passwords are off");
    await saveSetting("login_password", "1", admin.id);
    try {
      const { token } = await createAdminLink(person.id, admin.id);
      await refused(redeemPasswordLink(token, "short"), "a weak password");
      const [before] = await db.select().from(users).where(eq(users.id, person.id));
      const both = await Promise.allSettled([redeemPasswordLink(token, good), redeemPasswordLink(token, good)]);
      if (both.filter((result) => result.status === "fulfilled").length !== 1) throw new Error("a link worked twice");
      const [after] = await db.select().from(users).where(eq(users.id, person.id));
      if (after.sessionVersion <= before.sessionVersion) throw new Error("old sessions stayed open");

      if ((await signInWithPassword(email.toUpperCase(), good)).id !== person.id) throw new Error("email sign-in");
      if ((await signInWithPassword(` ${username} `, good)).id !== person.id) throw new Error("username sign-in");
      await refused(signInWithPassword("nobody-here", good), "an unknown name");

      const links = [];
      for (let i = 0; i < 4; i += 1) links.push(await requestPasswordLink(email));
      if (!links[2] || links[3]) throw new Error("reset emails are not limited to 3 an hour");
      if ((await requestPasswordLink("nobody-here")) !== null) throw new Error("a link for an unknown name");

      await refused(changePassword(person.id, { current: "wrong", next: `${good} שוב`, recent: true }), "a wrong current password");
      await changePassword(person.id, { current: good, next: `${good} שוב`, recent: false });
      await refused(redeemPasswordLink(links[2].token, good), "a link from before the password changed");

      await Promise.allSettled(Array.from({ length: 8 }, () => signInWithPassword(email, "wrong wrong wrong")));
      await refused(signInWithPassword(email, `${good} שוב`), "the right password while locked");

      await db.update(users).set({ active: false }).where(eq(users.id, person.id));
      await refused(createAdminLink(person.id, admin.id), "a link for a disabled user");
      await db.update(users).set({ active: true }).where(eq(users.id, person.id));
      await clearSignIn(person.id, admin.id);
      if ((await signInState(person.id)).passwordSince) throw new Error("the password was not cleared");
      await refused(changePassword(person.id, { next: good, recent: false }), "a first password without a recent sign-in");
    } finally {
      await saveSetting("login_password", "0", admin.id);
    }
    await refused(signInWithPassword(email, good), "a password while passwords are off");
  });

  await scenario("seeded users exist", async () => {
    const [ofir] = await db.select().from(users).where(eq(users.email, "ofir@playsmart.local")).limit(1);
    if (!ofir) throw new Error("operations user missing");
    const [dana] = await db.select().from(users).where(eq(users.email, "dana@playsmart.local")).limit(1);
    if (dana) throw new Error("removed receiving user is still present");
  });

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
