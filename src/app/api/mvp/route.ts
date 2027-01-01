import { connection, NextResponse } from "next/server";
import { lookupsFor, maskContactsFor } from "@/domain/role-data";
import { onboardingIsAutomatic, sendOnboarding } from "@/domain/onboarding";
import { withUser } from "@/lib/api-auth";
import { trustedOrigin } from "@/lib/trusted-origin";
import { parseBody, saveUserSchema, setUserActiveSchema, testNoticeSchema } from "@/lib/validators";
import {
  adjustStock,
  createCount,
  createPurchaseOrder,
  dismissDeadLetter,
  createReturn,
  decideCount,
  decideOrderChange,
  importProducts,
  itemHistory,
  listChangeRequests,
  listCounts,
  listDeadLetters,
  listLocations,
  listMessages,
  listNotifyChannels,
  listOrders,
  listPolicies,
  listProducts,
  listPromotions,
  listPurchaseOrders,
  listReturns,
  listSettings,
  listUsers,
  moveStock,
  previewPromotion,
  receivePurchaseOrder,
  replayDeadLetter,
  requestOrderChange,
  saveCoupon,
  saveInfluencer,
  saveLocation,
  savePolicy,
  saveProduct,
  savePromotion,
  saveSetting,
  saveUser,
  sendTestNotice,
  setUserActive,
  submitCount,
  unpackOrder,
} from "@/domain/mvp";

const VIEW_ROLES: Record<string, string[]> = {
  users: ["admin"],
  lookups: ["admin", "ops", "operations", "purchasing", "receiving", "sales", "marketing", "picker"],
  products: ["ops", "operations", "purchasing", "admin"],
  locations: ["ops", "operations", "receiving"],
  orders: ["sales", "ops", "operations"],
  receiving: ["receiving", "purchasing", "ops", "operations"],
  returns: ["ops", "operations"],
  counts: ["ops", "operations", "picker"],
  policies: ["admin"],
  promotions: ["marketing", "admin"],
  notices: ["ops", "operations", "admin"],
  history: ["ops", "operations", "marketing"],
  settings: ["admin"],
};

export async function GET(req: Request) {
  await connection();
  const view = new URL(req.url).searchParams.get("view") ?? "";
  const auth = await withUser(req, VIEW_ROLES[view] ?? ["admin"]);
  if (auth instanceof NextResponse) return auth;
  try {
    const url = new URL(req.url);
    if (view === "users") return NextResponse.json({ rows: await listUsers() });
    if (view === "products") {
      const rows = await listProducts();
      const canSeeCost = auth.user.roles.includes("admin") || auth.user.roles.includes("purchasing");
      return NextResponse.json({
        rows: canSeeCost ? rows : rows.map((row) => ({ ...row, storePrice: auth.user.roles.includes("picker") || auth.user.roles.includes("packer") ? null : row.storePrice })),
      });
    }
    if (view === "locations") return NextResponse.json({ rows: await listLocations() });
    if (view === "orders") {
      const [rows, requests] = await Promise.all([listOrders(), listChangeRequests()]);
      return NextResponse.json({
        rows: rows.map((row) => maskContactsFor(auth.user.roles, row)),
        requests: requests.map((row) => maskContactsFor(auth.user.roles, row)),
      });
    }
    if (view === "receiving") {
      const rows = await listPurchaseOrders();
      const canSeeCost = auth.user.roles.includes("admin") || auth.user.roles.includes("purchasing");
      return NextResponse.json({
        rows: canSeeCost
          ? rows
          : rows.map((row) => ({
              id: row.id,
              status: row.status,
              supplier: row.supplier,
              productId: row.productId,
              sku: row.sku,
              quantity: row.quantity,
              suggestedLocation: row.suggestedLocation,
            })),
      });
    }
    if (view === "lookups") {
      const [products, locations, orders] = await Promise.all([listProducts(), listLocations(), listOrders()]);
      return NextResponse.json(lookupsFor(auth.user.roles, { products, locations, orders }));
    }
    if (view === "returns") return NextResponse.json({ rows: await listReturns() });
    if (view === "counts") return NextResponse.json({ rows: await listCounts() });
    if (view === "policies") return NextResponse.json({ rows: await listPolicies() });
    if (view === "promotions") return NextResponse.json(await listPromotions());
    if (view === "notices") {
      return NextResponse.json({
        messages: await listMessages(),
        deadLetters: await listDeadLetters(),
        channels: await listNotifyChannels(),
      });
    }
    if (view === "history") {
      const productId = url.searchParams.get("productId");
      if (!productId) return NextResponse.json({ rows: [] });
      return NextResponse.json({ rows: await itemHistory(productId) });
    }
    if (view === "settings") return NextResponse.json({ rows: await listSettings() });
    return NextResponse.json({ error: "unknown view" }, { status: 400 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function POST(req: Request) {
  await connection();
  const body = (await req.json()) as Record<string, string>;
  const action = body.action ?? "";
  const roleByAction: Record<string, string[]> = {
    saveUser: ["admin"],
    setUserActive: ["admin"],
    saveProduct: ["admin", "purchasing", "ops", "operations"],
    importProducts: ["admin", "purchasing"],
    saveLocation: ["ops", "operations", "receiving"],
    moveStock: ["ops", "operations"],
    createPurchaseOrder: ["purchasing", "admin"],
    receivePurchaseOrder: ["receiving", "ops", "operations"],
    requestOrderChange: ["sales", "ops", "operations"],
    decideOrderChange: ["ops", "operations"],
    unpackOrder: ["ops", "operations", "admin"],
    createReturn: ["ops", "operations"],
    createCount: ["ops", "operations", "picker"],
    submitCount: ["ops", "operations", "picker"],
    decideCount: ["ops", "operations"],
    adjustStock: ["ops", "operations", "admin"],
    savePolicy: ["admin"],
    saveSetting: ["admin"],
    saveInfluencer: ["marketing", "admin"],
    saveCoupon: ["marketing", "admin"],
    savePromotion: ["marketing", "admin"],
    previewPromotion: ["marketing", "admin"],
    replayDeadLetter: ["ops", "operations"],
    dismissDeadLetter: ["ops", "operations"],
    sendTestNotice: ["ops", "operations", "admin"],
  };
  const auth = await withUser(req, roleByAction[action] ?? ["admin"]);
  if (auth instanceof NextResponse) return auth;
  const actorId = auth.user.id;
  try {
    if (action === "saveUser") {
      const input = parseBody(saveUserSchema, body);
      const row = await saveUser({ ...input, actorId });
      if (input.id || !row || !(await onboardingIsAutomatic())) return NextResponse.json({ row });
      // The user is already saved, so a letter that fails is reported and nothing is undone.
      const onboarding = await sendOnboarding(row.id, trustedOrigin(req), actorId).then(
        () => "sent",
        (error) => {
          console.error("join instructions failed", error instanceof Error ? error.message : error);
          return "failed";
        },
      );
      return NextResponse.json({ row, onboarding });
    }
    if (action === "setUserActive") {
      const { id, active } = parseBody(setUserActiveSchema, body);
      await setUserActive(id, active, actorId);
      return NextResponse.json({ ok: true });
    }
    if (action === "saveProduct") return NextResponse.json({ rows: await saveProduct({ ...body, actorId } as never) });
    if (action === "importProducts") return NextResponse.json(await importProducts(body.csv ?? "", actorId));
    if (action === "saveLocation") return NextResponse.json({ row: await saveLocation({ ...body, actorId } as never) });
    if (action === "moveStock") {
      await moveStock({ ...body, quantity: Number(body.quantity), actorId } as never);
      return NextResponse.json({ ok: true });
    }
    if (action === "createPurchaseOrder") {
      return NextResponse.json({
        row: await createPurchaseOrder({ ...body, quantity: Number(body.quantity), actorId } as never),
      });
    }
    if (action === "receivePurchaseOrder") {
      return NextResponse.json(
        await receivePurchaseOrder({
          purchaseOrderId: body.purchaseOrderId,
          receivedQty: Number(body.receivedQty),
          damagedQty: Number(body.damagedQty),
          locationId: body.locationId,
          locationBarcode: body.locationBarcode,
          actorId,
        }),
      );
    }
    if (action === "requestOrderChange") {
      return NextResponse.json(
        await requestOrderChange({
          orderId: body.orderId,
          kind: body.kind === "edit" ? "edit" : "cancel",
          detail: body.detail,
          actorId,
        }),
      );
    }
    if (action === "decideOrderChange") {
      await decideOrderChange({ requestId: body.requestId, approve: body.approve === "true", actorId });
      return NextResponse.json({ ok: true });
    }
    if (action === "unpackOrder") {
      await unpackOrder(body.orderId, actorId);
      return NextResponse.json({ ok: true });
    }
    if (action === "createReturn") {
      return NextResponse.json({
        row: await createReturn({
          orderId: body.orderId,
          productId: body.productId,
          quantity: Number(body.quantity),
          disposition: (body.disposition as "restock") ?? "restock",
          locationId: body.locationId,
          supplierReturn: body.supplierReturn === "true",
          actorId,
        }),
      });
    }
    if (action === "createCount") {
      return NextResponse.json({ row: await createCount({ ...body, actorId } as never) });
    }
    if (action === "submitCount") {
      await submitCount({ taskId: body.taskId, countedQty: Number(body.countedQty), actorId });
      return NextResponse.json({ ok: true });
    }
    if (action === "decideCount") {
      await decideCount({ taskId: body.taskId, approve: body.approve === "true", actorId });
      return NextResponse.json({ ok: true });
    }
    if (action === "adjustStock") {
      await adjustStock({
        productId: body.productId,
        locationId: body.locationId,
        quantity: Number(body.quantity),
        reason: body.reason,
        actorId,
      });
      return NextResponse.json({ ok: true });
    }
    if (action === "savePolicy") {
      await savePolicy(body.key, body.value, actorId);
      return NextResponse.json({ ok: true });
    }
    if (action === "saveSetting") {
      await saveSetting(body.key, body.value, actorId);
      return NextResponse.json({ ok: true });
    }
    if (action === "saveInfluencer") {
      return NextResponse.json({ row: await saveInfluencer(body.name, body.commissionValue || "10", actorId) });
    }
    if (action === "saveCoupon") {
      return NextResponse.json({
        row: await saveCoupon(body.code, body.influencerId || null, body.discountValue || "0", actorId),
      });
    }
    if (action === "savePromotion") {
      return NextResponse.json({
        row: await savePromotion({
          name: body.name,
          giftProductId: body.giftProductId,
          giftQuantity: Number(body.giftQuantity || 1),
          couponCode: body.couponCode,
          minimumSpend: body.minimumSpend,
          actorId,
        }),
      });
    }
    if (action === "previewPromotion") {
      return NextResponse.json({ rows: await previewPromotion(body.couponCode ?? "", Number(body.spend || 0)) });
    }
    if (action === "replayDeadLetter") {
      await replayDeadLetter(body.id, actorId);
      return NextResponse.json({ ok: true });
    }
    if (action === "dismissDeadLetter") {
      await dismissDeadLetter(body.id, actorId);
      return NextResponse.json({ ok: true });
    }
    if (action === "sendTestNotice") {
      const { targets } = parseBody(testNoticeSchema, { targets: (body as { targets?: unknown }).targets });
      return NextResponse.json({ row: await sendTestNotice(actorId, targets ?? {}) });
    }
    return NextResponse.json({ error: "unknown action" }, { status: 400 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
