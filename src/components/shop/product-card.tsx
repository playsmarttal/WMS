"use client";

import Link from "next/link";
import { useState } from "react";
import { useShopCart } from "./cart-context";
import { CATEGORY_ART, formatIls, type ShopCatalogItem } from "./use-shop-catalog";

export function ProductCard({ product }: { product: ShopCatalogItem }) {
  const { add } = useShopCart();
  const [qty, setQty] = useState(1);
  const out = product.available <= 0;

  return (
    <article className="shop-card">
      <Link href={`/shop/p/${product.sku}`}>
        <div className="shop-art" aria-hidden>
          {CATEGORY_ART[product.category] ?? "🎁"}
        </div>
        <h3>{product.description}</h3>
      </Link>
      <div className="shop-meta">
        {product.sku} · גיל {product.recommendedAge ?? "—"}
      </div>
      <div className="shop-price">{formatIls(product.consumerPrice)}</div>
      <div className={`shop-stock${out ? " out" : ""}`}>
        {out ? "אזל במלאי" : `נותרו עוד ${product.available}`}
      </div>
      <div className="shop-qty">
        <button type="button" onClick={() => setQty((n) => Math.max(1, n - 1))} disabled={out}>
          -
        </button>
        <span>{qty}</span>
        <button
          type="button"
          onClick={() => setQty((n) => Math.min(product.available || 1, n + 1))}
          disabled={out}
        >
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
    </article>
  );
}
