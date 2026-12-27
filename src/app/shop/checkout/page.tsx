"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useShopCart } from "@/components/shop/cart-context";
import { formatIls } from "@/components/shop/use-shop-catalog";
import { shippingFee, type ShopDelivery } from "@/lib/shop-pricing";

const DELIVERY: Array<{ id: ShopDelivery; label: string }> = [
  { id: "courier", label: "משלוח עד הבית" },
  { id: "pickup_point", label: "נקודת איסוף" },
  { id: "self_pickup", label: "איסוף עצמי מרחובות" },
  { id: "express", label: "משלוח אקספרס" },
];

export default function ShopCheckoutPage() {
  const router = useRouter();
  const { lines, clear, ready } = useShopCart();
  const [delivery, setDelivery] = useState<ShopDelivery>("courier");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const subtotal = useMemo(
    () => lines.reduce((sum, line) => sum + Number(line.consumerPrice) * line.quantity, 0),
    [lines],
  );
  const shipping = shippingFee(delivery, subtotal);

  async function submit(form: FormData) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/shop/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recipientName: String(form.get("name") ?? ""),
          recipientPhone: String(form.get("phone") ?? ""),
          recipientEmail: String(form.get("email") ?? "") || null,
          shipStreet: String(form.get("street") ?? ""),
          shipHouseNumber: String(form.get("house") ?? ""),
          shipCity: String(form.get("city") ?? ""),
          delivery,
          notes: String(form.get("notes") ?? "") || null,
          demoPayment: true,
          lines: lines.map((line) => ({ productId: line.productId, quantity: line.quantity })),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "ההזמנה נכשלה");
      clear();
      router.push(`/shop/thanks?order=${encodeURIComponent(data.order.externalId)}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "ההזמנה נכשלה");
    } finally {
      setBusy(false);
    }
  }

  if (!ready) {
    return (
      <main className="shop-section">
        <div className="shop-wrap shop-panel">טוען סל…</div>
      </main>
    );
  }

  if (lines.length === 0) {
    return (
      <main className="shop-section">
        <div className="shop-wrap shop-panel">הסל ריק. אי אפשר להשלים הזמנה.</div>
      </main>
    );
  }

  return (
    <main className="shop-section">
      <div className="shop-wrap shop-panel">
        <h1>תשלום והזמנה</h1>
        <p className="shop-meta">תשלום מדומה בלבד. לא מוזנים פרטי אשראי ואין חיוב.</p>
        <form
          className="shop-form"
          onSubmit={(event) => {
            event.preventDefault();
            void submit(new FormData(event.currentTarget));
          }}
        >
          <label>
            שם מלא
            <input name="name" required defaultValue="לקוח הדגמה" />
          </label>
          <label>
            טלפון
            <input name="phone" required defaultValue="0501234567" />
          </label>
          <label>
            אימייל
            <input name="email" type="email" defaultValue="demo@playsmart.local" />
          </label>
          <label>
            רחוב
            <input name="street" required defaultValue="אלנבי" />
          </label>
          <label>
            מספר בית
            <input name="house" defaultValue="10" />
          </label>
          <label>
            עיר
            <input name="city" required defaultValue="תל אביב" />
          </label>
          <label>
            משלוח
            <select
              value={delivery}
              onChange={(event) => setDelivery(event.target.value as ShopDelivery)}
            >
              {DELIVERY.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            הערות
            <textarea name="notes" rows={3} />
          </label>
          <p>
            ביניים {formatIls(subtotal)} · משלוח {formatIls(shipping)} · לתשלום{" "}
            {formatIls(subtotal + shipping)}
          </p>
          {error && <p className="shop-stock out">{error}</p>}
          <button className="shop-btn" type="submit" disabled={busy}>
            {busy ? "שולח הזמנה…" : "אישור תשלום מדומה"}
          </button>
        </form>
      </div>
    </main>
  );
}
