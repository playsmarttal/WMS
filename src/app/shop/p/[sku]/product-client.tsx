"use client";

import Link from "next/link";
import { useState } from "react";
import { useShopCart } from "@/components/shop/cart-context";
import { CATEGORY_ART, formatIls, useShopCatalog } from "@/components/shop/use-shop-catalog";
import { SHOP_CATEGORIES } from "@/db/storefront-catalog";

export function ShopProductClient({ sku }: { sku: string }) {
  const { products, ready, error } = useShopCatalog();
  const { add } = useShopCart();
  const [qty, setQty] = useState(1);
  const product = products.find((item) => item.sku === sku);
  const category = SHOP_CATEGORIES.find((item) => item.id === product?.category);

  if (!ready) {
    return (
      <main className="shop-section">
        <div className="shop-wrap">טוען מוצר…</div>
      </main>
    );
  }
  if (error || !product) {
    return (
      <main className="shop-section">
        <div className="shop-wrap">{error ?? "המוצר לא נמצא"}</div>
      </main>
    );
  }

  const out = product.available <= 0;

  return (
    <main className="shop-section">
      <div className="shop-wrap shop-product">
        <div className="shop-art" style={{ height: 240, fontSize: "4rem" }}>
          {CATEGORY_ART[product.category] ?? "🎁"}
        </div>
        <div className="shop-panel">
          <p className="shop-meta">
            <Link href="/shop/all">כל המוצרים</Link>
            {category ? ` · ${category.label}` : ""}
          </p>
          <h1>{product.description}</h1>
          <p className="shop-meta">
            מק״ט {product.sku} · גיל {product.recommendedAge ?? "—"}
          </p>
          <p className="shop-price">{formatIls(product.consumerPrice)}</p>
          <p className={`shop-stock${out ? " out" : ""}`}>
            {out ? "אזל במלאי" : `נותרו עוד ${product.available}`}
          </p>
          <div className="shop-qty" style={{ justifyContent: "flex-start", margin: "0.8rem 0" }}>
            <button type="button" onClick={() => setQty((n) => Math.max(1, n - 1))}>
              -
            </button>
            <span>{qty}</span>
            <button type="button" onClick={() => setQty((n) => n + 1)}>
              +
            </button>
          </div>
          <button
            type="button"
            className="shop-btn"
            disabled={out}
            onClick={() =>
              add(
                {
                  productId: product.id,
                  sku: product.sku,
                  description: product.description,
                  consumerPrice: product.consumerPrice,
                },
                qty,
              )
            }
          >
            הוספה לסל
          </button>
        </div>
      </div>
    </main>
  );
}
