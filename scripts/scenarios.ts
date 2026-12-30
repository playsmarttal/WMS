/**
 * Executable PoC scenarios against live DATABASE_URL.
 * Run: npm run test:scenarios
 */
import { config } from "dotenv";
config({ path: ".env.local" });
process.env.WMS_ALLOW_HEADER_AUTH = "1";

import { spawnSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { getDb } from "../src/db";
import { baskets, inventoryTransactions, locations, products, users } from "../src/db/schema";
import { createSimulatedOrder } from "../src/domain/orders";
import {
  completePick,
  markShort,
  scanPickLine,
  startPick,
} from "../src/domain/pick";
import { saveSetting, setUserActive } from "../src/domain/mvp";
import { listOpenPicks } from "../src/domain/open-picks";
import {
  completePack,
  reprintLabel,
  scanPackLine,
  startPack,
} from "../src/domain/pack";
import { handoverByTracking } from "../src/domain/handover";
import { listStockOnHand } from "../src/domain/stock";
import { resolveUser, userFromCookie } from "../src/domain/session";
import { revokeSessions, startSession } from "../src/domain/session-lifecycle";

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

async function scanProduct(line: { id: string; barcode: string; location: string }, userId: string, tag: string) {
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
  const picker = await resolveUser("rotem@playsmart.local");
  const catalog = await db.select().from(products).limit(3);
  if (catalog.length < 2) throw new Error("Need seeded products");
  const [basket] = await db.select().from(baskets).limit(1);
  if (!basket) throw new Error("Need seeded basket");

  await scenario("allocate + same-day order", async () => {
    const { order, allocation } = await createSimulatedOrder({
      type: "same_day",
      priceTier: "consumer",
      recipientName: "Scenario",
      recipientPhone: "0500000000",
      shipStreet: "Test",
      shipCity: "TLV",
      lines: [{ productId: catalog[0].id, quantity: 1 }],
      userId: picker.id,
      allocate: true,
    });
    if (allocation?.status !== "waiting_for_picking") {
      throw new Error(`expected waiting_for_picking got ${allocation?.status}`);
    }
    if (order.type !== "same_day") throw new Error("type");
  });

  await scenario("pick scan + idempotent clientScanId", async () => {
    const { order } = await createSimulatedOrder({
      type: "standard",
      priceTier: "consumer",
      recipientName: "Idem",
      recipientPhone: "050",
      shipStreet: "a",
      shipCity: "b",
      lines: [{ productId: catalog[1].id, quantity: 1 }],
      userId: picker.id,
    });
    const task = await startPick(order.id, basket.barcode, picker.id);
    const line = task.lines[0];
    await scanPickLine({
      pickTaskLineId: line.id,
      barcode: line.location,
      clientScanId: `scenario-idem-loc-${line.id}`,
      userId: picker.id,
    });
    const scanId = `scenario-idem-${line.id}`;
    const t1 = await scanPickLine({
      pickTaskLineId: line.id,
      barcode: line.barcode,
      clientScanId: scanId,
      userId: picker.id,
    });
    const t2 = await scanPickLine({
      pickTaskLineId: line.id,
      barcode: line.barcode,
      clientScanId: scanId,
      userId: picker.id,
    });
    if (t1.lines[0].pickedQty !== 1 || t2.lines[0].pickedQty !== 1) {
      throw new Error("idempotency failed");
    }
    await completePick(task.id, picker.id);
  });

  await scenario("two products on one shelf are picked after one shelf scan", async () => {
    const tag = Date.now();
    const [shelf] = await db
      .insert(locations)
      .values({ row: "SH", column: String(tag), bin: "1", locationType: "pick" })
      .returning();
    const pair = await db
      .insert(products)
      .values(
        [1, 2].map((n) => ({
          sku: `SH-${tag}-${n}`,
          barcode: `SH${tag}${n}`,
          description: `Shelf ${n}`,
          consumerPrice: "10",
        })),
      )
      .returning();
    await db.insert(inventoryTransactions).values(
      pair.map((product) => ({
        type: "opening_balance" as const,
        productId: product.id,
        toLocationId: shelf.id,
        quantity: 5,
      })),
    );
    const { order } = await createSimulatedOrder({
      type: "standard",
      priceTier: "consumer",
      recipientName: "Shelf",
      recipientPhone: "050",
      shipStreet: "a",
      shipCity: "b",
      lines: pair.map((product) => ({ productId: product.id, quantity: 1 })),
      userId: picker.id,
    });
    const [spare] = await db.insert(baskets).values({ barcode: `SH-${tag}` }).returning();
    const task = await startPick(order.id, spare.barcode, picker.id);
    const codes = [task.lines[0].location, pair[1].barcode, pair[0].barcode];
    for (const [index, barcode] of codes.entries()) {
      await scanPickLine({
        pickTaskId: task.id,
        barcode,
        clientScanId: `scenario-shelf-${tag}-${index}`,
        userId: picker.id,
      });
    }
    await completePick(task.id, picker.id);
  });

  await scenario("short pick → on_hold", async () => {
    const { order } = await createSimulatedOrder({
      type: "standard",
      priceTier: "consumer",
      recipientName: "Short",
      recipientPhone: "050",
      shipStreet: "a",
      shipCity: "b",
      lines: [{ productId: catalog[0].id, quantity: 1 }],
      userId: picker.id,
    });
    const task = await startPick(order.id, basket.barcode, picker.id);
    await markShort(task.lines[0].id, picker.id);
    await completePick(task.id, picker.id);
    const [row] = await db
      .select()
      .from((await import("../src/db/schema")).orders)
      .where(eq((await import("../src/db/schema")).orders.id, order.id))
      .limit(1);
    if (row.status !== "on_hold") throw new Error(`got ${row.status}`);
  });

  await scenario("a half-picked basket can be found and finished", async () => {
    const { order } = await createSimulatedOrder({
      type: "standard",
      priceTier: "consumer",
      recipientName: "Resume",
      recipientPhone: "050",
      shipStreet: "a",
      shipCity: "b",
      lines: [{ productId: catalog[1].id, quantity: 2 }],
      userId: picker.id,
    });
    const [spare] = await db.insert(baskets).values({ barcode: `RESUME-${Date.now()}` }).returning();
    const task = await startPick(order.id, spare.barcode, picker.id);
    const codes = [task.lines[0].location, task.lines[0].barcode];
    for (const [index, barcode] of codes.entries()) {
      await scanPickLine({
        pickTaskLineId: task.lines[0].id,
        barcode,
        clientScanId: `scenario-resume-${task.id}-${index}`,
        userId: picker.id,
      });
    }
    const found = (await listOpenPicks(picker.id)).find((row) => row.taskId === task.id);
    if (found?.pickedUnits !== 1 || found.expectedUnits !== 2) throw new Error("half-picked basket not listed");
    if (found.basketBarcode !== spare.barcode) throw new Error("wrong basket");
    const other = await resolveUser("tal@playsmart.local");
    if ((await listOpenPicks(other.id)).some((row) => row.taskId === task.id)) {
      throw new Error("shown as another worker's pick");
    }
    await scanPickLine({
      pickTaskLineId: task.lines[0].id,
      barcode: task.lines[0].barcode,
      clientScanId: `scenario-resume-${task.id}-last`,
      userId: picker.id,
    });
    await completePick(task.id, picker.id);
    if ((await listOpenPicks()).some((row) => row.taskId === task.id)) throw new Error("finished pick still listed");
  });

  await scenario("pack verify + label + reprint + handover", async () => {
    const { order } = await createSimulatedOrder({
      type: "standard",
      priceTier: "store",
      recipientName: "Pack",
      recipientPhone: "050",
      shipStreet: "a",
      shipHouseNumber: "1",
      shipCity: "Haifa",
      lines: [{ productId: catalog[1].id, quantity: 1 }],
      userId: picker.id,
    });
    const pick = await startPick(order.id, basket.barcode, picker.id);
    await scanProduct(pick.lines[0], picker.id, "scenario-pack");
    await completePick(pick.id, picker.id);
    const pack = await startPack(basket.barcode, picker.id);
    await scanPackLine({
      packTaskLineId: pack.lines[0].id,
      barcode: pack.lines[0].barcode,
      clientScanId: `scenario-pack-scan-${pack.lines[0].id}`,
      userId: picker.id,
    });
    const done = await completePack(pack.id, picker.id);
    if (!done.parcel?.tracking) throw new Error("no tracking");
    const reprinted = await reprintLabel(pack.id, picker.id);
    if (!reprinted.parcel?.labelUrl) throw new Error("no reprint");
    await handoverByTracking(done.parcel.tracking, picker.id);
  });

  await scenario("ledger stock reconciles", async () => {
    const stock = await listStockOnHand();
    if (!stock.length) throw new Error("empty stock");
    for (const row of stock) {
      if (row.onHand < 0) throw new Error(`${row.sku} negative onHand`);
      if (row.available > row.onHand) throw new Error(`${row.sku} available>onHand`);
    }
  });

  await scenario("two-line order reserves both products", async () => {
    const { allocation } = await createSimulatedOrder({
      type: "standard",
      priceTier: "consumer",
      recipientName: "שתי שורות",
      recipientPhone: "0500000066",
      shipStreet: "a",
      shipCity: "b",
      lines: [
        { productId: catalog[0].id, quantity: 1 },
        { productId: catalog[2].id, quantity: 1 },
      ],
      userId: picker.id,
    });
    if (allocation?.status !== "waiting_for_picking") {
      throw new Error(`expected waiting_for_picking got ${allocation?.status}`);
    }
  });

  await scenario("shortage → awaiting_stock, not a reservation", async () => {
    const { allocation } = await createSimulatedOrder({
      externalId: `SCN-SHORT-${Date.now()}`,
      type: "standard",
      priceTier: "consumer",
      recipientName: "אין מלאי",
      recipientPhone: "0500000099",
      shipStreet: "a",
      shipCity: "b",
      lines: [{ productId: catalog[0].id, quantity: 100000 }],
      userId: picker.id,
    });
    if (allocation?.status !== "awaiting_stock") {
      throw new Error(`expected awaiting_stock got ${allocation?.status}`);
    }
  });

  await scenario("same external id creates one order", async () => {
    const externalId = `SCN-DUP-${Date.now()}`;
    const first = await createSimulatedOrder({
      externalId,
      type: "standard",
      priceTier: "consumer",
      recipientName: "כפול",
      recipientPhone: "0500000088",
      shipStreet: "a",
      shipCity: "b",
      lines: [{ productId: catalog[1].id, quantity: 1 }],
      userId: picker.id,
    });
    const second = await createSimulatedOrder({
      externalId,
      type: "same_day",
      priceTier: "consumer",
      recipientName: "כפול",
      recipientPhone: "0500000088",
      shipStreet: "a",
      shipCity: "b",
      lines: [{ productId: catalog[1].id, quantity: 1 }],
      userId: picker.id,
    });
    if (!second.duplicate || second.order.id !== first.order.id) {
      throw new Error("duplicate external id created another order");
    }
  });

  await scenario("the same order sent several times at once is saved once", async () => {
    const externalId = `SCN-RACE-${Date.now()}`;
    const results = await Promise.all(
      Array.from({ length: 5 }, () =>
        createSimulatedOrder({
          externalId,
          type: "standard",
          priceTier: "consumer",
          recipientName: "כפול",
          recipientPhone: "0500000088",
          shipStreet: "a",
          shipCity: "b",
          lines: [{ productId: catalog[1].id, quantity: 1 }],
          userId: picker.id,
        }),
      ),
    );
    const created = results.filter((result) => !("duplicate" in result));
    if (created.length !== 1) throw new Error(`${created.length} requests created an order`);
    if (new Set(results.map((result) => result.order.id)).size !== 1) throw new Error("answers name different orders");
  });

  await scenario("product scan before location is rejected", async () => {
    const { order } = await createSimulatedOrder({
      type: "standard",
      priceTier: "consumer",
      recipientName: "מיקום",
      recipientPhone: "0500000077",
      shipStreet: "a",
      shipCity: "b",
      lines: [{ productId: catalog[0].id, quantity: 1 }],
      userId: picker.id,
    });
    if (!order) throw new Error("no order");
    const task = await startPick(order.id, basket.barcode, picker.id);
    let rejected = false;
    try {
      await scanPickLine({
        pickTaskLineId: task.lines[0].id,
        barcode: task.lines[0].barcode,
        clientScanId: `scenario-loc-first-${task.lines[0].id}`,
        userId: picker.id,
      });
    } catch {
      rejected = true;
    }
    if (!rejected) throw new Error("product scan was accepted before location");
  });

  await scenario("a missing email never signs in as a demo user", async () => {
    for (const email of [undefined, null, "", "   "]) {
      const found = await resolveUser(email).catch(() => null);
      if (found) throw new Error(`no email resolved to ${found.email}`);
    }
  });

  await scenario("session users exist", async () => {
    const [u] = await db
      .select()
      .from(users)
      .where(eq(users.email, "rotem@playsmart.local"))
      .limit(1);
    if (!u) throw new Error("picker missing");
  });

  await scenario("a copied cookie stops working after sign-out and after deactivation", async () => {
    const admin = await resolveUser("tal@playsmart.local");
    const email = `cookie-${Date.now()}@playsmart.local`;
    await db.insert(users).values({ name: "עוגייה", email });
    const person = await resolveUser(email);
    const first = (await startSession(person)).value;
    if ((await userFromCookie(first))?.id !== person.id) throw new Error("fresh cookie refused");
    await revokeSessions(person.id);
    if (await userFromCookie(first)) throw new Error("copied cookie works after sign-out");
    const second = (await startSession(person)).value;
    if (!(await userFromCookie(second))) throw new Error("new sign-in refused");
    await setUserActive(person.id, false, admin.id);
    await setUserActive(person.id, true, admin.id);
    if (await userFromCookie(second)) throw new Error("old cookie came back with the account");
  });

  await scenario("several units need the manual quantity setting, and never pass what is left", async () => {
    const { order } = await createSimulatedOrder({
      type: "standard",
      priceTier: "consumer",
      recipientName: "כמות",
      recipientPhone: "0500000077",
      shipStreet: "a",
      shipCity: "b",
      lines: [{ productId: catalog[0].id, quantity: 3 }],
      userId: picker.id,
      allocate: true,
    });
    const task = await startPick(order.id, "BASKET-06", picker.id);
    const line = task.lines[0];
    const scan = (barcode: string, quantity?: number) =>
      scanPickLine({
        pickTaskId: task.id,
        barcode,
        quantity,
        clientScanId: `qty-${randomUUID()}`,
        userId: picker.id,
      });
    await scan(line.location);
    await saveSetting("pick_quantity_mode", "scan", picker.id);
    if (!(await scan(line.barcode, 2).then(() => false, () => true))) throw new Error("scan mode took 2 units");
    await saveSetting("pick_quantity_mode", "manual", picker.id);
    try {
      if (!(await scan(line.barcode, 99).then(() => false, () => true))) throw new Error("took more than ordered");
      const after = await scan(line.barcode, 2);
      if (after.lines[0].pickedQty !== 2) throw new Error(`picked ${after.lines[0].pickedQty}`);
      const done = await scan(line.barcode, 1);
      if (done.lines[0].status !== "picked") throw new Error(done.lines[0].status);
      const ledger = await getDb()
        .select({ quantity: inventoryTransactions.quantity })
        .from(inventoryTransactions)
        .where(eq(inventoryTransactions.sourceId, line.id));
      const units = ledger.reduce((sum, row) => sum + row.quantity, 0);
      if (units !== 3) throw new Error(`ledger ${units}`);
    } finally {
      await saveSetting("pick_quantity_mode", "scan", picker.id);
    }
  });

  await scenario("adding an admin is explicit and never re-activates a user", async () => {
    const email = `scn-admin-${Date.now()}@playsmart.local`;
    const addAdmin = () =>
      spawnSync(process.execPath, ["scripts/add-admin.mjs", email, "מנהל בדיקה"], {
        env: process.env,
        encoding: "utf8",
      });
    const created = addAdmin();
    if (created.status !== 0) throw new Error(`add-admin failed: ${created.stderr}`);
    const person = await resolveUser(email);
    if (!person.roles.includes("admin")) throw new Error("admin role missing");

    await db.update(users).set({ active: false }).where(eq(users.id, person.id));
    if (addAdmin().status === 0) throw new Error("add-admin accepted a disabled user");
    const [row] = await db.select().from(users).where(eq(users.id, person.id)).limit(1);
    if (row.active) throw new Error("a disabled user was re-activated");
  });

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
