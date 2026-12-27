"use client";

import { useEffect, useState } from "react";
import { FloorButton } from "@/components/floor-button";
import { ScreenGate } from "@/components/screen-gate";
import { useFeedback } from "@/components/ui-feedback";
import { WaitingNotice } from "@/components/waiting-notice";
import { he } from "@/i18n/he";
import { humanError } from "@/lib/human-error";
import { getCatalog, type CatalogProduct } from "@/lib/catalog-cache";

export default function OrdersPage() {
  return (
    <ScreenGate screen="orders">
      <OrderForm />
    </ScreenGate>
  );
}

function OrderForm() {
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [productId, setProductId] = useState("");
  const [qty, setQty] = useState(1);
  const [type, setType] = useState<"standard" | "same_day">("standard");
  const [priceTier, setPriceTier] = useState<"consumer" | "store">("consumer");
  const [channelName, setChannelName] = useState("website");
  const [notes, setNotes] = useState("");
  const [coupon, setCoupon] = useState("");
  const [name, setName] = useState("לקוח בדיקה");
  const [phone, setPhone] = useState("0501234567");
  const [street, setStreet] = useState("אלנבי");
  const [house, setHouse] = useState("10");
  const [city, setCity] = useState("תל אביב");
  const [giftProductId, setGiftProductId] = useState("");
  const [deliveryMethod, setDeliveryMethod] = useState<"courier" | "store_run" | "self_pickup">("courier");
  const [deliveryInstruction, setDeliveryInstruction] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const { toast } = useFeedback();

  useEffect(() => {
    getCatalog()
      .then(({ products: items }) => {
        setProducts(items);
        if (items[0]) setProductId(items[0].id);
      })
      .catch((e: Error) => toast(humanError(e.message), "error"));
  }, []);

  async function submit() {
    setBusy(true);
    setResult(null);
    try {
      const lines: Array<{ productId: string; quantity: number; type?: "purchased" | "gift" }> = [
        { productId, quantity: qty, type: "purchased" },
      ];
      if (giftProductId) {
        lines.push({ productId: giftProductId, quantity: 1, type: "gift" });
      }
      const res = await fetch("/api/orders/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type,
          priceTier,
          channelName,
          notes: notes || null,
          couponCode: coupon || null,
          deliveryMethod,
          deliveryInstruction: deliveryInstruction || null,
          recipientName: name,
          recipientPhone: phone,
          shipStreet: street,
          shipHouseNumber: house,
          shipCity: city,
          lines,
          allocate: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? he.common.error);
      toast(he.orders.created, "success");
      setResult(
        `${data.order.externalId} → ${data.allocation?.status ?? data.order.status}` +
          (data.allocation?.shortages?.length
            ? ` (${data.allocation.shortages.join("; ")})`
            : ""),
      );
    } catch (err) {
      toast(humanError(err instanceof Error ? err.message : he.common.error), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-10">
      <h1 className="text-2xl font-semibold">{he.orders.title}</h1>
      <p className="mt-1 text-zinc-600">{he.orders.subtitle}</p>

      {result && (
        <p className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-emerald-800">
          {result}
        </p>
      )}

      <div className="mt-6 space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm">
            סוג
            <select
              className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2"
              value={type}
              onChange={(e) => setType(e.target.value as "standard" | "same_day")}
            >
              <option value="standard">{he.orders.standard}</option>
              <option value="same_day">{he.orders.sameDay}</option>
            </select>
          </label>
          <label className="block text-sm">
            {he.orders.source}
            <select
              className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2"
              value={channelName}
              onChange={(e) => setChannelName(e.target.value)}
            >
              <option value="website">{he.orders.sourceWebsite}</option>
              <option value="sales_agent">{he.orders.sourceSales}</option>
              <option value="bug">{he.orders.sourceBug}</option>
              <option value="mirakl">{he.orders.sourceMirakl}</option>
            </select>
          </label>
          <label className="block text-sm">
            מחירון
            <select
              className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2"
              value={priceTier}
              onChange={(e) =>
                setPriceTier(e.target.value as "consumer" | "store")
              }
            >
              <option value="consumer">{he.orders.consumer}</option>
              <option value="store">{he.orders.store}</option>
            </select>
          </label>
        </div>

        <label className="block text-sm">
          מוצר
          <select
            className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2"
            value={productId}
            onChange={(e) => setProductId(e.target.value)}
          >
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.sku} — {p.description}
              </option>
            ))}
          </select>
        </label>

        <label className="block text-sm">
          כמות
          <input
            type="number"
            min={1}
            className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2"
            value={qty}
            onChange={(e) => setQty(Number(e.target.value))}
          />
        </label>

        <label className="block text-sm">
          שורת מתנה (אופציונלי)
          <select
            className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2"
            value={giftProductId}
            onChange={(e) => setGiftProductId(e.target.value)}
          >
            <option value="">ללא</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.sku} — {p.description}
              </option>
            ))}
          </select>
        </label>

        <label className="block text-sm">
          הערות (עטיפת מתנה וכו׳)
          <input
            className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </label>

        <label className="block text-sm">
          שיטת מסירה
          <select
            className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2"
            value={deliveryMethod}
            onChange={(e) => setDeliveryMethod(e.target.value as "courier" | "store_run" | "self_pickup")}
          >
            <option value="courier">שליח</option>
            <option value="store_run">ריצת חנות</option>
            <option value="self_pickup">איסוף עצמי</option>
          </select>
        </label>

        <label className="block text-sm">
          הוראת חבילה
          <input
            className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2"
            value={deliveryInstruction}
            onChange={(e) => setDeliveryInstruction(e.target.value)}
          />
        </label>

        <label className="block text-sm">
          קופון
          <input
            className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2"
            value={coupon}
            onChange={(e) => setCoupon(e.target.value)}
          />
        </label>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm">
            שם
            <input
              className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <label className="block text-sm">
            טלפון
            <input
              className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </label>
          <label className="block text-sm">
            רחוב
            <input
              className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2"
              value={street}
              onChange={(e) => setStreet(e.target.value)}
            />
          </label>
          <label className="block text-sm">
            מספר
            <input
              className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2"
              value={house}
              onChange={(e) => setHouse(e.target.value)}
            />
          </label>
          <label className="block text-sm sm:col-span-2">
            עיר
            <input
              className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2"
              value={city}
              onChange={(e) => setCity(e.target.value)}
            />
          </label>
        </div>

        {busy && <WaitingNotice />}

        <FloorButton
          icon="plus"
          disabled={busy || !productId}
          onClick={() => void submit()}
          className="w-full"
        >
          {busy ? he.common.waiting : he.orders.submit}
        </FloorButton>
      </div>
    </main>
  );
}
