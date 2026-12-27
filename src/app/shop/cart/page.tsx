"use client";

import Link from "next/link";
import { useShopCart } from "@/components/shop/cart-context";
import { formatIls } from "@/components/shop/use-shop-catalog";

export default function ShopCartPage() {
  const { lines, setQty, ready } = useShopCart();
  const subtotal = lines.reduce(
    (sum, line) => sum + Number(line.consumerPrice) * line.quantity,
    0,
  );

  return (
    <main className="shop-section">
      <div className="shop-wrap shop-panel">
        <h1>סל קניות</h1>
        {!ready && <p>טוען סל…</p>}
        {ready && lines.length === 0 && <p>הסל ריק. <Link href="/shop/all">לכל המוצרים</Link></p>}
        {lines.map((line) => (
          <div
            key={line.productId}
            style={{ display: "flex", justifyContent: "space-between", gap: "1rem", padding: "0.7rem 0", borderBottom: "1px solid #e2eae8" }}
          >
            <div>
              <strong>{line.description}</strong>
              <div className="shop-meta">{line.sku}</div>
            </div>
            <div className="shop-qty">
              <button type="button" onClick={() => setQty(line.productId, line.quantity - 1)}>
                -
              </button>
              <span>{line.quantity}</span>
              <button type="button" onClick={() => setQty(line.productId, line.quantity + 1)}>
                +
              </button>
            </div>
            <div>{formatIls(Number(line.consumerPrice) * line.quantity)}</div>
          </div>
        ))}
        {lines.length > 0 && (
          <>
            <p className="shop-price" style={{ marginTop: "1rem" }}>
              סה״כ ביניים {formatIls(subtotal)}
            </p>
            <Link href="/shop/checkout" className="shop-btn" style={{ display: "inline-block" }}>
              לתשלום
            </Link>
          </>
        )}
      </div>
    </main>
  );
}
