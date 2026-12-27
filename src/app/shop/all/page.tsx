"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useMemo } from "react";
import { ProductCard } from "@/components/shop/product-card";
import { useShopCatalog } from "@/components/shop/use-shop-catalog";
import { SHOP_CATEGORIES } from "@/db/storefront-catalog";

function AllProducts() {
  const params = useSearchParams();
  const { products, error, ready } = useShopCatalog();
  const cat = params.get("cat");
  const age = params.get("age");
  const q = (params.get("q") ?? "").trim();

  const filtered = useMemo(() => {
    return products.filter((product) => {
      if (cat && product.category !== cat) return false;
      if (age && product.recommendedAge !== age) return false;
      if (q && !`${product.description} ${product.sku}`.includes(q)) return false;
      return true;
    });
  }, [products, cat, age, q]);

  const title =
    SHOP_CATEGORIES.find((category) => category.id === cat)?.label ??
    (q ? `חיפוש: ${q}` : "כל המוצרים");

  return (
    <main className="shop-section">
      <div className="shop-wrap">
        <h1>{title}</h1>
        {!ready && <p>טוען קטלוג…</p>}
        {error && <p>{error}</p>}
        <p className="shop-meta">{filtered.length} מוצרים</p>
        <div className="shop-grid">
          {filtered.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      </div>
    </main>
  );
}

export default function ShopAllPage() {
  return (
    <Suspense fallback={<main className="shop-section"><div className="shop-wrap">טוען…</div></main>}>
      <AllProducts />
    </Suspense>
  );
}
