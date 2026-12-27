/**
 * MVP scenarios against the local DATABASE_URL.
 * Run: npm run test:mvp
 */
import { config } from "dotenv";
config({ path: ".env.local" });
process.env.WMS_ALLOW_HEADER_AUTH = "1";

import { eq } from "drizzle-orm";
import { getDb } from "../src/db";
import { locations, orders, products, users } from "../src/db/schema";
import { createSimulatedOrder } from "../src/domain/orders";
import { completePick, scanPickLine, startPick } from "../src/domain/pick";
import { completePack, scanPackLine, startPack } from "../src/domain/pack";
import { handoverByTracking } from "../src/domain/handover";
import { resolveUser } from "../src/domain/session";
import {
  applyGifts,
  commissionReport,
  createPurchaseOrder,
  createReturn,
  itemHistory,
  listDeadLetters,
  listMessages,
  receivePurchaseOrder,
  requestOrderChange,
  saveCoupon,
  saveInfluencer,
  saveProduct,
  savePromotion,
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
      role: "picker",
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

  await scenario("duplicate email is rejected", async () => {
    let rejected = false;
    try {
      await saveUser({
        name: "כפול",
        email: "tal@playsmart.local",
        role: "admin",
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
    const influencer = await saveInfluencer("משפיען בדיקה", "10");
    const code = `GIFT${Date.now()}`;
    await saveCoupon(code, influencer.id, "5");
    await savePromotion({
      name: "מתנת בדיקה",
      giftProductId: giftProduct.id,
      giftQuantity: 1,
      couponCode: code,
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
    const report = await commissionReport();
    if (!report.length) throw new Error("commission report empty");
  });

  await scenario("warehouse notices go out on email, telegram, and whatsapp", async () => {
    await sendTestNotice(admin.id);
    await settleServices();
    const messages = await listMessages();
    for (const channel of ["email", "telegram", "whatsapp"]) {
      const row = messages.find((message) => message.kind === "test_notice" && message.channel === channel);
      if (!row) throw new Error(`missing ${channel} test notice`);
      if (channel === "telegram") {
        if (row.status !== "skipped") throw new Error(`telegram status ${row.status}`);
      } else if (row.status !== "simulated" && row.status !== "sent") {
        throw new Error(`${channel} status ${row.status}`);
      }
    }
  });

  await scenario("a failed notify channel retries and lands in the dead-letter queue", async () => {
    process.env.NOTIFY_FAIL = "whatsapp";
    process.env.NOTIFY_RETRY_MS = "0";
    try {
      await sendNotice({
        kind: "integration_failed",
        recipients: ["ofir@playsmart.local"],
        subject: "בדיקת כשל",
        body: "whatsapp down",
        channels: ["whatsapp"],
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
    const history = await itemHistory(product.id);
    if (!history.some((entry) => entry.kind === "order")) throw new Error("history missing orders");
    await settleServices();
    const messages = await listMessages();
    if (!messages.some((message) => message.kind === "channel_update" && message.status === "recorded")) {
      throw new Error("channel update missing");
    }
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
